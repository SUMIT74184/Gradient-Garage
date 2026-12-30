"""Rules behind the Lab pages: runs, guesses, the failure log, re-run scores and blind votes."""

import hashlib
import math
import re
import secrets
import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.errors import Conflict, Forbidden, Invalid, NotFound
from app.models import (
    TEAM_ROLES,
    Badge,
    BlindPair,
    BlindVote,
    ContentItem,
    ContentType,
    Model,
    Reproduction,
    RunGuess,
    RunNote,
    RunPoint,
    Status,
    TrainingRun,
    User,
)
from app.schemas.lab import NoteIn, PairIn, PointIn, ReproductionIn, RunIn
from app.services.auth import now
from app.services.history import audit

ACTIVE = ("scheduled", "live")
# Guesses close at this share of the run: later on, the curve gives the answer away
GUESS_UNTIL = 0.5
MAX_POINTS_PER_RUN = 50_000
# Points sent when a page opens; longer runs are thinned evenly
CHART_POINTS = 1500
# A live run that hasn't reported for this long is shown as "no signal"
SILENT_AFTER = timedelta(minutes=10)
# A re-run within 2% of the published score counts as reproducing it
TOLERANCE = 0.02
# Below this many votes a blind-test percentage means very little, so it isn't shown
MIN_VOTES = 20


def visitor_hash(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def _iso(d: datetime | None) -> str | None:
    return d.isoformat() if d else None


# ---------- runs ----------


def get_run(db: Session, slug: str, *, lock: bool = False) -> TrainingRun:
    stmt = select(TrainingRun).where(TrainingRun.slug == slug)
    run = db.scalar(stmt.with_for_update() if lock else stmt)
    if run is None:
        raise NotFound("run not found")
    return run


def own_run(db: Session, slug: str, actor: User) -> TrainingRun:
    run = get_run(db, slug, lock=True)
    if run.owner_id != actor.id:
        raise Forbidden("only the account that started this run can write to it")
    return run


def create_run(db: Session, payload: RunIn, actor: User) -> TrainingRun:
    base = re.sub(r"[^a-z0-9]+", "-", payload.title.lower()).strip("-")[:70] or "run"
    data = payload.model_dump(exclude={"scheduled"})
    run = TrainingRun(**data, slug=f"{base}-{secrets.token_hex(3)}", owner_id=actor.id, last_step=0)
    run.status = "scheduled" if payload.scheduled else "live"
    if not payload.scheduled:
        run.started_at = run.last_seen_at = now()
    db.add(run)
    db.flush()
    audit(db, actor=actor, action="run.create", entity_type="run", entity_id=str(run.id), entity_label=run.title)
    return run


def add_points(db: Session, run: TrainingRun, points: list[PointIn]) -> int:
    if run.status not in ACTIVE:
        raise Conflict(f"this run is {run.status}; it can't take more points")
    have = db.scalar(select(func.count()).where(RunPoint.run_id == run.id)) or 0
    if have + len(points) > MAX_POINTS_PER_RUN:
        raise Conflict(f"a run can hold {MAX_POINTS_PER_RUN:,} points; log less often")
    if run.status == "scheduled":
        run.status = "live"
        run.started_at = now()
    db.add_all(
        RunPoint(run_id=run.id, step=p.step, metrics=p.metrics, at=p.at or now(),
                 system=p.system.model_dump(by_alias=True, exclude_none=True) if p.system else None)
        for p in points
    )
    run.last_step = max(run.last_step, *(p.step for p in points))
    run.last_seen_at = now()
    return len(points)


def add_note(db: Session, run: TrainingRun, note: NoteIn, at: datetime | None = None) -> RunNote:
    n = RunNote(run_id=run.id, step=note.step, kind=note.kind, text=note.text, at=at or now())
    db.add(n)
    db.flush()
    return n


def finish_run(db: Session, run: TrainingRun, *, score: float | None, status: str, actor: User) -> TrainingRun:
    if run.status not in ACTIVE:
        raise Conflict(f"this run is already {run.status}")
    run.status = status
    run.final_score = score
    run.finished_at = now()
    audit(db, actor=actor, action="run.finish", entity_type="run", entity_id=str(run.id), entity_label=run.title, changes={"status": status, "score": score})
    return run


def guesses_open(run: TrainingRun) -> bool:
    if run.status == "scheduled":
        return True
    return run.status == "live" and (run.total_steps is None or run.last_step < run.total_steps * GUESS_UNTIL)


def run_out(run: TrainingRun) -> dict[str, Any]:
    silent = run.status == "live" and run.last_seen_at is not None and now() - run.last_seen_at > SILENT_AFTER
    return {
        "slug": run.slug,
        "title": run.title,
        "description": run.description,
        "modelSlug": run.model_slug,
        "hardware": run.hardware,
        "config": run.config or {},
        "totalSteps": run.total_steps,
        "lastStep": run.last_step,
        "metricName": run.metric_name,
        "metricUnit": run.metric_unit,
        "lowerIsBetter": run.lower_is_better,
        "finalScore": run.final_score,
        "status": run.status,
        "silent": silent,
        "guessesOpen": guesses_open(run),
        "startedAt": _iso(run.started_at),
        "lastSeenAt": _iso(run.last_seen_at),
        "finishedAt": _iso(run.finished_at),
    }


def list_runs(db: Session) -> list[dict[str, Any]]:
    """Live and scheduled runs first, then the newest finished ones, each with a small loss sparkline."""
    runs = list(
        db.scalars(
            select(TrainingRun)
            .order_by(TrainingRun.status.in_(ACTIVE).desc(), TrainingRun.started_at.desc().nulls_first())
            .limit(60)
        )
    )
    guesses = dict(db.execute(select(RunGuess.run_id, func.count()).group_by(RunGuess.run_id)).all())
    return [{**run_out(r), "guessCount": guesses.get(r.id, 0), "spark": _spark(db, r.id)} for r in runs]


def _spark(db: Session, run_id: uuid.UUID) -> list[list[float]]:
    pts = _thinned(db, run_id, 60)
    key = next((k for k in ("train_loss", "loss") if any(k in p["metrics"] for p in pts)), None)
    key = key or next((k for p in pts for k in p["metrics"]), None)
    return [[p["step"], p["metrics"][key]] for p in pts if key in p["metrics"]] if key else []


def _thinned(db: Session, run_id: uuid.UUID, limit: int) -> list[dict[str, Any]]:
    """At most about `limit` points, thinned per set of metrics so rare ones (evals) aren't all dropped."""
    total = db.scalar(select(func.count()).where(RunPoint.run_id == run_id)) or 0
    every = max(1, math.ceil(total / limit))
    rows = db.execute(
        text(
            """
            SELECT id, step, metrics, system, at FROM (
              SELECT p.*, row_number() OVER w AS n, count(*) OVER (PARTITION BY keys) AS size
              FROM (SELECT rp.*, (SELECT string_agg(k, ',' ORDER BY k) FROM jsonb_object_keys(rp.metrics) k) AS keys
                    FROM run_points rp WHERE run_id = :run) p
              WINDOW w AS (PARTITION BY keys ORDER BY id)
            ) t WHERE (n - 1) % :every = 0 OR n = size ORDER BY id
            """
        ),
        {"run": run_id, "every": every},
    )
    return [_point(r) for r in rows]


def _point(r: Any) -> dict[str, Any]:
    return {"id": r.id, "step": r.step, "metrics": r.metrics, "system": r.system, "at": r.at.isoformat()}


def _note(n: RunNote) -> dict[str, Any]:
    return {"id": n.id, "kind": n.kind, "text": n.text, "step": n.step, "at": n.at.isoformat()}


def run_detail(db: Session, run: TrainingRun, *, after: int | None, visitor: str | None) -> dict[str, Any]:
    if after is None:
        points = _thinned(db, run.id, CHART_POINTS)
    else:
        rows = db.scalars(select(RunPoint).where(RunPoint.run_id == run.id, RunPoint.id > after).order_by(RunPoint.id).limit(500))
        points = [_point(r) for r in rows]
    notes = db.scalars(select(RunNote).where(RunNote.run_id == run.id).order_by(RunNote.at, RunNote.id))
    owner = db.get(User, run.owner_id) if run.owner_id else None
    return {
        **run_out(run),
        "owner": owner.username if owner else None,
        "points": points,
        "notes": [_note(n) for n in notes],
        "guesses": guess_summary(db, run, visitor),
    }


# ---------- guesses ----------


def guess_summary(db: Session, run: TrainingRun, visitor: str | None) -> dict[str, Any]:
    rows = list(db.scalars(select(RunGuess).where(RunGuess.run_id == run.id)))
    mine = next((g for g in rows if visitor and g.visitor == visitor), None)
    out: dict[str, Any] = {"count": len(rows), "mine": mine.value if mine else None, "myRank": None, "median": None, "closest": []}
    # While guessing is open, others' guesses stay hidden so they don't steer anyone
    if rows and not guesses_open(run):
        values = sorted(g.value for g in rows)
        mid = len(values) // 2
        out["median"] = values[mid] if len(values) % 2 else (values[mid - 1] + values[mid]) / 2
    if run.final_score is not None and rows:
        ranked = sorted(rows, key=lambda g: (abs(g.value - run.final_score), g.at))
        out["closest"] = [
            {"name": (g.user.username or g.user.name) if g.user and g.user.is_active else None, "value": g.value, "mine": g is mine}
            for g in ranked[:5]
        ]
        if mine:
            out["myRank"] = ranked.index(mine) + 1
    return out


def guess(db: Session, run: TrainingRun, *, visitor: str, value: float, user: User | None) -> None:
    if not guesses_open(run):
        raise Conflict("guessing has closed for this run")
    stmt = insert(RunGuess).values(run_id=run.id, visitor=visitor, value=value, user_id=user.id if user else None)
    db.execute(
        stmt.on_conflict_do_update(
            index_elements=["run_id", "visitor"],
            set_={"value": stmt.excluded.value, "user_id": func.coalesce(stmt.excluded.user_id, RunGuess.user_id), "at": func.now()},
        )
    )


# ---------- failure log ----------


def released_models(db: Session) -> list[Model]:
    """Published models that are really out. "Coming soon" ones carry sample reports, which must not be shown as facts."""
    rows = db.scalars(select(Model).where(Model.status == Status.published))
    return [m for m in rows if Badge.coming_soon.value not in (m.badges or [])]


def findings(db: Session, *, q: str = "", model: str = "", result: str = "failed") -> dict[str, Any]:
    names = dict(db.execute(select(func.lower(ContentItem.slug), ContentItem.name).where(ContentItem.type == ContentType.model, ContentItem.status == Status.published)).all())
    out: list[dict[str, Any]] = []
    for m in released_models(db):
        report = m.training or {}
        for i, f in enumerate(report.get("findings") or []):
            out.append({
                "id": f"report:{m.slug}:{i}", "source": "report", "result": f["result"], "text": f["text"],
                "model": {"slug": m.slug, "name": m.name}, "run": None, "step": None,
                "at": report.get("trainedAt") or _iso(m.published_at),
            })
    for n, r in db.execute(select(RunNote, TrainingRun).join(TrainingRun, TrainingRun.id == RunNote.run_id)):
        slug = r.model_slug
        name = names.get(slug.lower()) if slug else None
        out.append({
            "id": f"run:{n.id}", "source": "run", "result": n.kind, "text": n.text,
            "model": {"slug": slug, "name": name} if name else None,
            "run": {"slug": r.slug, "title": r.title}, "step": n.step, "at": n.at.isoformat(),
        })
    # A finding noted during a run is often copied into the model's report too; list it once, with the run
    noted = {f["text"] for f in out if f["source"] == "run"}
    out = [f for f in out if f["source"] == "run" or f["text"] not in noted]
    models = {f["model"]["slug"]: f["model"]["name"] for f in out if f["model"]}
    counts = {k: sum(f["result"] == k for f in out) for k in ("failed", "worked", "note")}
    words = q.lower().split()

    def keep(f: dict[str, Any]) -> bool:
        if result != "all" and f["result"] != result:
            return False
        if model and (f["model"] or {}).get("slug", "").lower() != model.lower():
            return False
        hay = " ".join([f["text"], (f["model"] or {}).get("name") or "", (f["run"] or {}).get("title") or ""]).lower()
        return all(w in hay for w in words)

    items = sorted((f for f in out if keep(f)), key=lambda f: f["at"] or "", reverse=True)
    return {"items": items[:300], "total": len(items), "counts": counts, "models": [{"slug": s, "name": n} for s, n in sorted(models.items(), key=lambda x: x[1])]}


# ---------- re-run scores ----------


def matches(published: float, score: float) -> bool:
    return abs(score - published) <= max(abs(published) * TOLERANCE, 1e-9)


def reproduction_out(r: Reproduction) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "model": r.item.slug,
        "modelName": r.item.name,
        "benchmark": r.benchmark,
        "publishedScore": r.published_score,
        "score": r.score,
        "difference": round(r.score - r.published_score, 6),
        "matches": matches(r.published_score, r.score),
        # The team re-running its own scores isn't an independent check
        "byTeam": r.user.role in TEAM_ROLES,
        "by": r.user.username,
        "hardware": r.hardware,
        "outputsUrl": r.outputs_url,
        "notes": r.notes,
        "status": r.status,
        "at": r.updated_at.isoformat(),
    }


def summarise(rows: list[Reproduction], current: dict[tuple[str, str], float]) -> dict[str, dict[str, dict[str, Any]]]:
    """model → benchmark → counts of accepted, independent re-runs of the score as it's published now."""
    out: dict[str, dict[str, dict[str, Any]]] = {}
    for r in rows:
        published = current.get((r.item.slug, r.benchmark))
        # A re-run of an older published score says nothing about the current one
        if r.status != "accepted" or r.user.role in TEAM_ROLES or published is None or published != r.published_score:
            continue
        s = out.setdefault(r.item.slug, {}).setdefault(r.benchmark, {"reruns": 0, "matching": 0, "maxDifference": 0.0})
        s["reruns"] += 1
        if matches(published, r.score):
            s["matching"] += 1
            s["maxDifference"] = max(s["maxDifference"], round(abs(r.score - published), 6))
    return out


def reproductions(db: Session, model: str | None = None) -> dict[str, Any]:
    stmt = select(Reproduction).join(ContentItem, ContentItem.id == Reproduction.content_id).where(Reproduction.status == "accepted")
    if model:
        stmt = stmt.where(func.lower(ContentItem.slug) == model.lower())
    rows = list(db.scalars(stmt.order_by(Reproduction.updated_at.desc())))
    current = {(m.slug, b.name): b.score for m in released_models(db) for b in m.benchmarks}
    return {"summary": summarise(rows, current), "items": [reproduction_out(r) for r in rows[: 200 if model else 30]]}


def submit_reproduction(db: Session, payload: ReproductionIn, user: User) -> Reproduction:
    if user.email_verified_at is None:
        raise Forbidden("confirm your email address first")
    item = next((m for m in released_models(db) if m.slug.lower() == payload.model.lower()), None)
    if item is None:
        raise NotFound("this checkpoint has no measured scores to re-run yet")
    bench = next((b for b in item.benchmarks if b.name.lower() == payload.benchmark.lower()), None)
    if bench is None:
        raise Invalid("unknown benchmark", errors=[{"loc": ["benchmark"], "msg": "This checkpoint has no such score"}])
    r = db.scalar(select(Reproduction).where(Reproduction.content_id == item.id, Reproduction.benchmark == bench.name, Reproduction.user_id == user.id))
    if r is None:
        r = Reproduction(content_id=item.id, benchmark=bench.name, user_id=user.id)
        db.add(r)
    r.published_score, r.score = bench.score, payload.score
    r.hardware, r.outputs_url, r.notes = payload.hardware, payload.outputs_url, payload.notes
    r.status, r.reviewed_by_id, r.reviewed_at, r.updated_at = "pending", None, None, now()
    db.flush()
    return r


def review(db: Session, rid: uuid.UUID, status: str, actor: User) -> Reproduction:
    r = db.get(Reproduction, rid)
    if r is None:
        raise NotFound("re-run not found")
    before, r.status = r.status, status
    r.reviewed_by_id, r.reviewed_at = actor.id, now()
    audit(db, actor=actor, action="reproduction.review", entity_type="reproduction", entity_id=str(r.id), entity_label=f"{r.item.name} · {r.benchmark}", changes={"status": [before, status]})
    return r


# ---------- blind test ----------


def _tuned_is_left(visitor: str, pair_id: uuid.UUID) -> bool:
    """A coin flip that stays the same for one visitor and pair, so a reload can't reveal the answer."""
    return hashlib.sha256(f"{visitor}:{pair_id}".encode()).digest()[0] % 2 == 0


def next_pair(db: Session, visitor: str) -> dict[str, Any]:
    pairs = list(db.scalars(select(BlindPair).where(BlindPair.active).order_by(BlindPair.position, BlindPair.created_at, BlindPair.id)))
    seen = set(db.scalars(select(BlindVote.pair_id).where(BlindVote.visitor == visitor)))
    todo = next((p for p in pairs if p.id not in seen), None)
    out: dict[str, Any] = {"total": len(pairs), "done": sum(p.id in seen for p in pairs), "pair": None}
    if todo:
        left = _tuned_is_left(visitor, todo.id)
        out["pair"] = {
            "id": str(todo.id), "question": todo.question, "prompt": todo.prompt,
            "left": todo.tuned_output if left else todo.base_output,
            "right": todo.base_output if left else todo.tuned_output,
        }
    return out


def vote(db: Session, pair_id: uuid.UUID, visitor: str, side: str) -> dict[str, Any]:
    pair = db.get(BlindPair, pair_id)
    if pair is None or not pair.active:
        raise NotFound("this pair isn't available any more")
    left = _tuned_is_left(visitor, pair.id)
    choice = "tie" if side == "tie" else "tuned" if (side == "left") == left else "base"
    # First answer counts; voting again after seeing the reveal changes nothing
    db.execute(insert(BlindVote).values(pair_id=pair.id, visitor=visitor, choice=choice).on_conflict_do_nothing())
    return {"choice": choice, "tunedSide": "left" if left else "right", "baseSlug": pair.base_slug, "tunedSlug": pair.tuned_slug}


def _wilson(k: int, n: int, z: float = 1.96) -> tuple[float, float]:
    p = k / n
    mid = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return max(0.0, mid - half), min(1.0, mid + half)


def blind_results(db: Session) -> list[dict[str, Any]]:
    pairs = dict(db.execute(select(BlindPair.tuned_slug, func.count()).where(BlindPair.active).group_by(BlindPair.tuned_slug)).all())
    tally: dict[tuple[str, str], dict[str, int]] = {}
    for base, tuned in db.execute(select(BlindPair.base_slug, BlindPair.tuned_slug).where(BlindPair.active).distinct()):
        tally[(base, tuned)] = {"tuned": 0, "base": 0, "tie": 0}
    rows = db.execute(
        select(BlindPair.base_slug, BlindPair.tuned_slug, BlindVote.choice, func.count())
        .join(BlindVote, BlindVote.pair_id == BlindPair.id).where(BlindPair.active)
        .group_by(BlindPair.base_slug, BlindPair.tuned_slug, BlindVote.choice)
    )
    for base, tuned, choice, n in rows:
        tally[(base, tuned)][choice] = n
    out = []
    for (base, tuned), t in sorted(tally.items()):
        votes = sum(t.values())
        decided = t["tuned"] + t["base"]
        enough = decided >= MIN_VOTES
        lo, hi = _wilson(t["tuned"], decided) if enough else (None, None)
        out.append({
            "baseSlug": base, "tunedSlug": tuned, "pairs": pairs.get(tuned, 0), "votes": votes, "needed": MIN_VOTES,
            # Percentages (and the split behind them) only once there are enough votes to mean something
            "tuned": t["tuned"] if enough else None, "base": t["base"] if enough else None, "tie": t["tie"] if enough else None,
            "share": t["tuned"] / decided if enough else None, "low": lo, "high": hi,
        })
    return out


def add_pairs(db: Session, pairs: list[PairIn], actor: User) -> list[BlindPair]:
    start = (db.scalar(select(func.max(BlindPair.position))) or 0) + 1
    rows = [BlindPair(**p.model_dump(), position=start + i) for i, p in enumerate(pairs)]
    db.add_all(rows)
    db.flush()
    audit(db, actor=actor, action="blind.add", entity_type="blind_pair", entity_label=f"{len(rows)} blind-test pairs", changes={"count": len(rows)})
    return rows


def pair_out(p: BlindPair, votes: int) -> dict[str, Any]:
    return {
        "id": str(p.id), "baseSlug": p.base_slug, "tunedSlug": p.tuned_slug, "question": p.question, "prompt": p.prompt,
        "baseOutput": p.base_output, "tunedOutput": p.tuned_output, "active": p.active, "votes": votes,
    }
