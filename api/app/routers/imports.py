"""Importing repositories from GitHub, GitLab, Hugging Face and allowed self-hosted servers.
See docs/import-plan.md for the design and its security rules."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from pydantic import Field

from app.deps import Actor, Db, require_repos_enabled
from app.models import RepoKind, Visibility
from app.schemas.content import CamelModel
from app.services import importer

router = APIRouter(prefix="/imports", tags=["imports"])


class PreviewIn(CamelModel):
    url: Annotated[str, Field(min_length=1, max_length=500)]
    # A read-only access token for a private source. Checked by the importer, never stored by a preview
    token: Annotated[str, Field(max_length=1000)] = ""
    # Use the member's connected GitHub / GitLab account for this server
    use_connection: bool = False


class ImportIn(CamelModel):
    url: Annotated[str, Field(min_length=1, max_length=500)]
    name: Annotated[str, Field(min_length=1, max_length=100)]
    kind: RepoKind = RepoKind.code
    visibility: Visibility = Visibility.public
    description: Annotated[str, Field(max_length=2000)] = ""
    # "I have the right to publish this code here" (needed for public repos)
    confirm_rights: bool = False
    token: Annotated[str, Field(max_length=1000)] = ""
    use_connection: bool = False


def _no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


@router.post("/preview", dependencies=[Depends(require_repos_enabled)])
def preview(db: Db, user: Actor, payload: PreviewIn, response: Response) -> dict:
    """Looks the repository up without copying anything: name, size, branches, default branch."""
    _no_store(response)
    out = importer.preview(db, user, payload.url, payload.token, payload.use_connection)
    db.commit()  # a connected account's token may have been refreshed
    return out


@router.post("", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_repos_enabled)])
def start(db: Db, user: Actor, payload: ImportIn, response: Response) -> dict:
    _no_store(response)
    job = importer.create_job(db, user, url=payload.url, name=payload.name, kind=payload.kind, visibility=payload.visibility,
                              description=payload.description, confirm_rights=payload.confirm_rights,
                              token=payload.token, use_connection=payload.use_connection)
    db.commit()
    importer.wake()
    return importer.job_out(job, db)


@router.get("")
def mine(db: Db, user: Actor, response: Response) -> dict:
    _no_store(response)
    return {"items": [importer.job_out(j, db) for j in importer.list_jobs(db, user)]}


@router.get("/{job_id}")
def get(db: Db, user: Actor, job_id: uuid.UUID, response: Response) -> dict:
    _no_store(response)
    return importer.job_out(importer.get_job(db, user, job_id), db)


@router.post("/{job_id}/cancel")
def cancel(db: Db, user: Actor, job_id: uuid.UUID, response: Response) -> dict:
    _no_store(response)
    job = importer.cancel_job(db, user, job_id)
    db.commit()
    return importer.job_out(job, db)
