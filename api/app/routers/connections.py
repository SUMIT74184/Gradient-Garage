"""Connected GitHub / GitLab accounts (read-only) for importing a member's repositories.
The OAuth code exchange happens here; no endpoint ever returns a token."""

from typing import Annotated, Literal

from fastapi import APIRouter, Query, Response, status
from pydantic import Field

from app.deps import Actor, Db
from app.schemas.content import CamelModel
from app.services import connections as svc

router = APIRouter(prefix="/connections", tags=["connections"])

Provider = Literal["github", "gitlab"]
Host = Annotated[str | None, Query(max_length=255)]


class StartIn(CamelModel):
    host: Annotated[str | None, Field(max_length=255)] = None
    # GitHub: skip the install page and go straight to authorize (the app is already installed)
    authorize: bool = False


class FinishIn(CamelModel):
    code: Annotated[str, Field(min_length=1, max_length=500)]
    state: Annotated[str, Field(min_length=1, max_length=2000)]


def _no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


@router.get("")
def overview(db: Db, user: Actor, response: Response) -> dict:
    _no_store(response)
    return svc.overview(db, user)


@router.post("/{provider}/start")
def start(user: Actor, provider: Provider, payload: StartIn, response: Response) -> dict:
    """The provider's authorize URL; the website redirects the member there."""
    _no_store(response)
    return {"url": svc.start(user, provider, payload.host, authorize_only=payload.authorize)}


@router.post("/{provider}/finish")
def finish(db: Db, user: Actor, provider: Provider, payload: FinishIn, response: Response) -> dict:
    _no_store(response)
    conn = svc.finish(db, user, provider, payload.code, payload.state)
    db.commit()
    return {"provider": conn.provider, "host": conn.host, "connection": svc.connection_out(conn)}


@router.get("/{provider}/repos")
def repos(db: Db, user: Actor, provider: Provider, response: Response, host: Host = None,
          q: Annotated[str, Query(max_length=100)] = "", page: Annotated[int, Query(ge=1, le=100)] = 1) -> dict:
    _no_store(response)
    out = svc.list_repos(db, user, provider, host, q, page)
    db.commit()
    return out


@router.delete("/{provider}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect(db: Db, user: Actor, provider: Provider, host: Host = None) -> None:
    svc.disconnect(db, user, provider, host)
    db.commit()
