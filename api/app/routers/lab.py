"""The Lab: live runs, failure log, re-run scores, blind test. Public reads; writes say who may call them."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy import func, select

from app.config import get_settings
from app.deps import Actor, Db, Editor, Token, Viewer, is_internal
from app.errors import Forbidden
from app.models import BlindPair, BlindVote, Reproduction, Role, TokenScope, User
from app.schemas.lab import FinishIn, GuessIn, NoteIn, PairPatch, PairsIn, PointsIn, ReproductionIn, ReviewIn, RunIn, VoteIn
from app.services import auth as auth_svc
from app.services import lab as svc
from app.services import repos as repos_svc

router = APIRouter(prefix="/lab", tags=["lab"])
admin_router = APIRouter(prefix="/lab", tags=["admin: lab"])


def runner(db: Db, token: Token) -> User:
    """A team member, signed in with a session or (for training scripts) a write access token."""
    found = repos_svc.user_for_access_token(db, token)
    if found:
        user, scope = found
        if scope is not TokenScope.write:
            raise Forbidden("this access token is read-only; create one with write access")
    else:
        user = auth_svc.user_for_token(db, token)
    if not auth_svc.has_role(user, Role.editor):
        raise Forbidden("publishing runs needs the editor role")
    return user


Runner = Annotated[User, Depends(runner)]


def from_website(request: Request) -> bool:
    """Guesses and votes are counted per visitor cookie, which only the website can vouch for.
    Local setups often run without a matching secret, so it's only enforced in production."""
    return is_internal(request) or not get_settings().is_production


def website(request: Request) -> None:
    if not from_website(request):
        raise Forbidden("only the website can send this")


Website = Depends(website)


# ---------- runs ----------


@router.get("/runs")
def list_runs(db: Db) -> list[dict]:
    return svc.list_runs(db)


@router.get("/runs/{slug}")
def get_run(db: Db, request: Request, slug: str, after: int | None = Query(None, ge=0)) -> dict:
    raw = request.headers.get("x-visitor", "") if from_website(request) else ""
    return svc.run_detail(db, svc.get_run(db, slug), after=after, visitor=svc.visitor_hash(raw) if raw else None)


@router.post("/runs", status_code=status.HTTP_201_CREATED)
def create_run(db: Db, actor: Runner, payload: RunIn) -> dict:
    run = svc.create_run(db, payload, actor)
    db.commit()
    return svc.run_out(run)


@router.post("/runs/{slug}/log")
def log_points(db: Db, actor: Runner, slug: str, payload: PointsIn) -> dict:
    added = svc.add_points(db, svc.own_run(db, slug, actor), payload.points)
    db.commit()
    return {"added": added}


@router.post("/runs/{slug}/notes", status_code=status.HTTP_201_CREATED)
def add_note(db: Db, actor: Runner, slug: str, payload: NoteIn) -> dict:
    note = svc.add_note(db, svc.own_run(db, slug, actor), payload)
    db.commit()
    return {"id": note.id}


@router.post("/runs/{slug}/finish")
def finish_run(db: Db, actor: Runner, slug: str, payload: FinishIn) -> dict:
    run = svc.finish_run(db, svc.own_run(db, slug, actor), score=payload.score, status=payload.status, actor=actor)
    db.commit()
    return svc.run_out(run)


@router.post("/runs/{slug}/guess", dependencies=[Website])
def guess(db: Db, viewer: Viewer, slug: str, payload: GuessIn) -> dict:
    visitor = svc.visitor_hash(payload.visitor)
    run = svc.get_run(db, slug)
    svc.guess(db, run, visitor=visitor, value=payload.value, user=viewer)
    db.commit()
    return svc.guess_summary(db, run, visitor)


# ---------- failure log ----------


@router.get("/findings")
def findings(
    db: Db, response: Response, q: str = Query("", max_length=200), model: str = Query("", max_length=200),
    result: str = Query("failed", pattern="^(failed|worked|note|all)$"),
) -> dict:
    response.headers["Cache-Control"] = "public, max-age=30"
    return svc.findings(db, q=q, model=model, result=result)


# ---------- re-run scores ----------


@router.get("/reproductions")
def reproductions(db: Db, model: str | None = Query(None, max_length=200)) -> dict:
    return svc.reproductions(db, model)


@router.post("/reproductions", status_code=status.HTTP_201_CREATED)
def submit_reproduction(db: Db, actor: Actor, payload: ReproductionIn) -> dict:
    r = svc.submit_reproduction(db, payload, actor)
    db.commit()
    return svc.reproduction_out(r)


# ---------- blind test ----------


@router.get("/blind/next", dependencies=[Website])
def next_pair(db: Db, request: Request) -> dict:
    return svc.next_pair(db, svc.visitor_hash(request.headers.get("x-visitor", "")))


@router.post("/blind/{pair_id}/vote", dependencies=[Website])
def vote(db: Db, pair_id: uuid.UUID, payload: VoteIn) -> dict:
    out = svc.vote(db, pair_id, svc.visitor_hash(payload.visitor), payload.choice)
    db.commit()
    return out


@router.get("/blind/results")
def blind_results(db: Db) -> list[dict]:
    return svc.blind_results(db)


# ---------- admin (mounted under /admin, which needs Viewer or above) ----------


@admin_router.get("/reproductions")
def review_queue(db: Db, status: str = Query("pending", pattern="^(pending|accepted|rejected)$")) -> dict:
    rows = db.scalars(select(Reproduction).where(Reproduction.status == status).order_by(Reproduction.updated_at.desc()).limit(200))
    counts = dict(db.execute(select(Reproduction.status, func.count()).group_by(Reproduction.status)).all())
    return {"items": [svc.reproduction_out(r) for r in rows], "counts": counts}


@admin_router.post("/reproductions/{rid}/review")
def review(db: Db, actor: Editor, rid: uuid.UUID, payload: ReviewIn) -> dict:
    r = svc.review(db, rid, payload.status, actor)
    db.commit()
    return svc.reproduction_out(r)


@admin_router.get("/pairs")
def list_pairs(db: Db) -> list[dict]:
    votes = dict(db.execute(select(BlindVote.pair_id, func.count()).group_by(BlindVote.pair_id)).all())
    return [svc.pair_out(p, votes.get(p.id, 0)) for p in db.scalars(select(BlindPair).order_by(BlindPair.position, BlindPair.created_at))]


@admin_router.post("/pairs", status_code=status.HTTP_201_CREATED)
def add_pairs(db: Db, actor: Editor, payload: PairsIn) -> dict:
    rows = svc.add_pairs(db, payload.pairs, actor)
    db.commit()
    return {"added": len(rows)}


@admin_router.patch("/pairs/{pair_id}")
def patch_pair(db: Db, actor: Editor, pair_id: uuid.UUID, payload: PairPatch) -> dict:
    pair = db.get(BlindPair, pair_id)
    if pair is None:
        raise svc.NotFound("pair not found")
    pair.active = payload.active
    svc.audit(db, actor=actor, action="blind.toggle", entity_type="blind_pair", entity_id=str(pair.id), entity_label=pair.prompt[:80], changes={"active": payload.active})
    db.commit()
    return svc.pair_out(pair, 0)


@admin_router.post("/runs/{slug}/stop")
def stop_run(db: Db, actor: Editor, slug: str) -> dict:
    """For a run whose script died without finishing."""
    run = svc.finish_run(db, svc.get_run(db, slug, lock=True), score=None, status="stopped", actor=actor)
    db.commit()
    return svc.run_out(run)


@admin_router.delete("/runs/{slug}", status_code=status.HTTP_204_NO_CONTENT)
def delete_run(db: Db, actor: Editor, slug: str) -> None:
    run = svc.get_run(db, slug, lock=True)
    svc.audit(db, actor=actor, action="run.delete", entity_type="run", entity_id=str(run.id), entity_label=run.title)
    db.delete(run)
    db.commit()
