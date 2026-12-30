"""Repositories: Explore, create/update/delete, browsing (tree, file, raw, history, diff, ZIP),
browser commits, stars, profiles, usernames and access tokens."""

import mimetypes
import re
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from pydantic import Field
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.deps import Actor, Db, Editor, Viewer, require_repos_enabled
from app.errors import Conflict, Invalid, NotFound
from app.models import ContentItem, RepoKind, TokenScope, Visibility
from app.schemas.content import CamelModel
from app.services import git
from app.services import repos as svc
from app.services.auth import user_out

router = APIRouter(prefix="/repos", tags=["repos"])
users_router = APIRouter(prefix="/users", tags=["repos"])
me_router = APIRouter(prefix="/auth/me", tags=["repos"])
admin_router = APIRouter(prefix="/content", tags=["repos"])

README_RE = re.compile(r"^readme(\.(md|markdown|mdown|txt|rst))?$", re.I)
TEXT_LIMIT = 1024 * 1024  # files shown in the browser
README_LIMIT = 512 * 1024


# ---------- schemas ----------


class RepoCreate(CamelModel):
    name: Annotated[str, Field(min_length=1, max_length=100)]
    kind: RepoKind = RepoKind.code
    description: Annotated[str, Field(max_length=2000)] = ""
    visibility: Visibility = Visibility.public
    readme: bool = True


class RepoPatch(CamelModel):
    name: Annotated[str | None, Field(max_length=100)] = None
    kind: RepoKind | None = None
    description: Annotated[str | None, Field(max_length=2000)] = None
    visibility: Visibility | None = None
    default_branch: Annotated[str | None, Field(max_length=200)] = None


class FileOp(CamelModel):
    action: Literal["create", "update", "delete"]
    path: Annotated[str, Field(min_length=1, max_length=4096)]
    # update only: the file's old path when renaming
    previous_path: Annotated[str | None, Field(max_length=4096)] = None
    content: str | None = None
    branch: Annotated[str | None, Field(max_length=200)] = None
    message: Annotated[str, Field(max_length=5000)] = ""
    # The branch head the editor started from; a different head means someone else changed it
    expected_head: Annotated[str | None, Field(pattern=r"^[0-9a-f]{40}$")] = None


class StarIn(CamelModel):
    starred: bool = True


class UsernameIn(CamelModel):
    username: Annotated[str, Field(min_length=1, max_length=39)]


class TokenIn(CamelModel):
    name: Annotated[str, Field(min_length=1, max_length=100)]
    scope: TokenScope = TokenScope.read
    expires_in_days: Annotated[int | None, Field(ge=1, le=366)] = None


class LinkIn(CamelModel):
    repo: Annotated[str | None, Field(max_length=200)] = None


# ---------- helpers ----------


def _commit_brief(c: git.CommitInfo | None) -> dict | None:
    if c is None:
        return None
    return {"sha": c.sha, "shortSha": c.sha[:7], "subject": c.subject, "authorName": c.author_name, "committedAt": c.committed_at.isoformat()}


def _location(r: git.Resolved) -> dict:
    return {"ref": r.ref, "refKind": r.kind, "sha": r.sha, "path": r.path}


def _resolve(repo, spec: str) -> tuple:
    path = svc.path_of(repo)
    if git.is_empty(path):
        raise NotFound("this repository is empty", empty=True)
    return path, git.resolve_spec(path, spec, repo.default_branch)


# ---------- explore & CRUD ----------


@router.get("")
def explore(
    db: Db,
    q: Annotated[str, Query(max_length=200)] = "",
    kind: RepoKind | None = None,
    sort: Literal["updated", "stars", "new", "name"] = "updated",
    page: Annotated[int, Query(ge=1, le=1000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 30,
) -> dict:
    return svc.explore(db, q=q, kind=kind, sort=sort, page=page, page_size=page_size)


@router.post("", status_code=status.HTTP_201_CREATED, dependencies=[Depends(require_repos_enabled)])
def create_repo(db: Db, user: Actor, payload: RepoCreate) -> dict:
    repo = svc.create(db, user, name=payload.name, kind=payload.kind, description=payload.description,
                      visibility=payload.visibility, readme=payload.readme)
    db.commit()
    return svc.repo_out(repo, db, user)


@router.get("/{owner}/{name}")
def get_repo(db: Db, viewer: Viewer, owner: str, name: str) -> dict:
    repo = svc.get_readable(db, owner, name, viewer)
    out = svc.repo_out(repo, db, viewer)
    path = svc.path_of(repo)
    all_refs = git.refs(path)
    out["empty"] = not any(r.kind == "branch" for r in all_refs)
    out["branches"] = sorted((r.name for r in all_refs if r.kind == "branch"), key=lambda b: (b != repo.default_branch, b.lower()))
    out["tags"] = sorted((r.name for r in all_refs if r.kind == "tag"), key=str.lower, reverse=True)
    out["limits"] = {"maxFileMb": get_settings().repo_max_file_mb}
    return out


@router.patch("/{owner}/{name}")
def update_repo(db: Db, user: Actor, owner: str, name: str, payload: RepoPatch) -> dict:
    repo = svc.get_writable(db, owner, name, user)
    svc.update(db, repo, user, name=payload.name, description=payload.description, kind=payload.kind,
               visibility=payload.visibility, default_branch=payload.default_branch)
    db.commit()
    return svc.repo_out(repo, db, user)


@router.delete("/{owner}/{name}", status_code=status.HTTP_204_NO_CONTENT)
def delete_repo(db: Db, user: Actor, owner: str, name: str) -> None:
    repo = svc.get_readable(db, owner, name, user)
    folder = svc.delete_repo(db, repo, user)
    db.commit()
    git.remove(folder)


@router.put("/{owner}/{name}/star")
def star(db: Db, user: Actor, owner: str, name: str, payload: StarIn) -> dict:
    repo = svc.get_readable(db, owner, name, user)
    count = svc.set_star(db, repo, user, payload.starred)
    db.commit()
    return {"starred": payload.starred, "stars": count}


# ---------- browsing ----------


@router.get("/{owner}/{name}/tree")
def tree(db: Db, viewer: Viewer, owner: str, name: str, spec: Annotated[str, Query(max_length=4300)] = "") -> dict:
    repo = svc.get_readable(db, owner, name, viewer)
    path, r = _resolve(repo, spec)
    otype = git.object_type(path, r.sha, r.path)
    if otype is None:
        raise NotFound(f"{r.path} not found on {r.ref}")
    if otype != "tree":
        return {**_location(r), "type": "file"}
    entries = git.ls_tree(path, r.sha, r.path)
    latest = git.last_commits(path, r.sha, r.path, [e.name for e in entries[:1000]])
    head = git.log(path, r.sha, r.path, limit=1)
    readme = None
    for e in sorted((e for e in entries if e.type == "file" and README_RE.match(e.name)), key=lambda e: not e.name.lower().endswith((".md", ".markdown"))):
        data = git.read_blob(path, r.sha, e.path, README_LIMIT + 1)
        if not git.is_binary(data):
            readme = {"path": e.path, "name": e.name, "text": data[:README_LIMIT].decode(errors="replace"), "truncated": len(data) > README_LIMIT}
        break
    return {
        **_location(r),
        "type": "dir",
        "lastCommit": _commit_brief(head[0] if head else None),
        "commitCount": git.count_commits(path, r.sha, r.path),
        "entries": [
            {"name": e.name, "path": e.path, "type": e.type, "size": e.size, "lastCommit": _commit_brief(latest.get(e.name))}
            for e in entries
        ],
        "readme": readme,
    }


@router.get("/{owner}/{name}/blob")
def blob(db: Db, viewer: Viewer, owner: str, name: str, spec: Annotated[str, Query(max_length=4300)] = "") -> dict:
    repo = svc.get_readable(db, owner, name, viewer)
    path, r = _resolve(repo, spec)
    otype = git.object_type(path, r.sha, r.path) if r.path else "tree"
    if otype is None:
        raise NotFound(f"{r.path} not found on {r.ref}")
    if otype != "blob":
        return {**_location(r), "type": "dir"}
    size = git.blob_size(path, r.sha, r.path)
    data = git.read_blob(path, r.sha, r.path, TEXT_LIMIT + 1)
    binary = git.is_binary(data)
    head = git.log(path, r.sha, r.path, limit=1)
    return {
        **_location(r),
        "type": "file",
        "name": r.path.rsplit("/", 1)[-1],
        "size": size,
        "binary": binary,
        "truncated": len(data) > TEXT_LIMIT,
        "text": None if binary else data[:TEXT_LIMIT].decode(errors="replace"),
        "lastCommit": _commit_brief(head[0] if head else None),
    }


# Types the browser may render inline. Everything else is plain text or a download,
# so no file in a repo can ever run as a page on the site's origin.
INLINE_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/svg+xml", "application/pdf",
                "video/mp4", "video/webm", "audio/mpeg", "audio/wav", "audio/ogg"}


@router.get("/{owner}/{name}/raw")
def raw(db: Db, viewer: Viewer, owner: str, name: str, spec: Annotated[str, Query(max_length=4300)] = "", download: bool = False) -> StreamingResponse:
    repo = svc.get_readable(db, owner, name, viewer)
    path, r = _resolve(repo, spec)
    if not r.path or git.object_type(path, r.sha, r.path) != "blob":
        raise NotFound("file not found")
    filename = r.path.rsplit("/", 1)[-1]
    size = git.blob_size(path, r.sha, r.path)
    guessed = mimetypes.guess_type(filename)[0] or ""
    if guessed in INLINE_TYPES:
        ctype = guessed
    else:
        ctype = "application/octet-stream" if git.is_binary(git.read_blob(path, r.sha, r.path, 8000)) else "text/plain; charset=utf-8"
    ascii_name = re.sub(r'[^A-Za-z0-9._-]', "_", filename)
    headers = {
        "Content-Length": str(size),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; media-src 'self'; sandbox",
        "Content-Disposition": f'{"attachment" if download else "inline"}; filename="{ascii_name}"',
        "Cache-Control": "private, max-age=60" if repo.visibility is Visibility.private else "public, max-age=60",
    }
    return StreamingResponse(git.stream_blob(path, r.sha, r.path), media_type=ctype, headers=headers)


@router.get("/{owner}/{name}/archive")
def archive(db: Db, viewer: Viewer, owner: str, name: str, ref: Annotated[str, Query(max_length=300)] = "") -> StreamingResponse:
    repo = svc.get_readable(db, owner, name, viewer)
    path, r = _resolve(repo, ref)
    if r.path:
        raise NotFound("no such branch, tag or commit")
    label = re.sub(r"[^A-Za-z0-9._-]", "-", r.ref)
    prefix = f"{repo.name}-{label}"
    return StreamingResponse(
        git.stream_archive(path, r.sha, prefix), media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{prefix}.zip"', "Cache-Control": "private, no-store"},
    )


@router.get("/{owner}/{name}/commits")
def commits(db: Db, viewer: Viewer, owner: str, name: str, spec: Annotated[str, Query(max_length=4300)] = "",
            page: Annotated[int, Query(ge=1, le=10000)] = 1) -> dict:
    repo = svc.get_readable(db, owner, name, viewer)
    path, r = _resolve(repo, spec)
    per = 30
    rows = git.log(path, r.sha, r.path, skip=(page - 1) * per, limit=per + 1)
    return {**_location(r), "page": page, "hasMore": len(rows) > per, "commits": [c.out() for c in rows[:per]]}


@router.get("/{owner}/{name}/commit/{sha}")
def commit_detail(db: Db, viewer: Viewer, owner: str, name: str, sha: str) -> dict:
    repo = svc.get_readable(db, owner, name, viewer)
    if not git.SHA_RE.match(sha):
        raise NotFound("commit not found")
    path = svc.path_of(repo)
    full = git.resolve_commit(path, sha)
    if not full:
        raise NotFound("commit not found")
    c = git.commit(path, full)
    return {**c.out(), "diff": git.diff(path, full, c.parents[0] if c.parents else None)}


# ---------- writing from the browser ----------


@router.post("/{owner}/{name}/upload")
async def upload(
    db: Db,
    user: Actor,
    owner: str,
    name: str,
    files: Annotated[list[UploadFile], File()],
    paths: Annotated[list[str] | None, Form()] = None,
    dir: Annotated[str, Form(max_length=4096)] = "",
    branch: Annotated[str, Form(max_length=200)] = "",
    message: Annotated[str, Form(max_length=5000)] = "",
) -> dict:
    """Files (optionally with folder-relative `paths`, same order) committed into `dir` on `branch`."""
    s = get_settings()
    repo = svc.get_writable(db, owner, name, user)
    base = git.check_path(dir)
    if paths and len(paths) != len(files):
        raise Invalid("paths and files don't match up")
    max_file = s.repo_max_file_mb * 1024 * 1024
    total = 0
    changes = []
    for i, f in enumerate(files):
        rel = (paths[i] if paths else None) or f.filename or ""
        target = git.check_path(f"{base}/{rel}" if base else rel, allow_empty=False)
        if f.size is not None and f.size > max_file:
            raise Invalid(f"{target} is larger than {s.repo_max_file_mb} MB (large-file support is coming)")
        data = await f.read(max_file + 1)
        if len(data) > max_file:
            raise Invalid(f"{target} is larger than {s.repo_max_file_mb} MB (large-file support is coming)")
        total += len(data)
        if total > s.repo_max_push_mb * 1024 * 1024:
            raise Invalid(f"uploads are limited to {s.repo_max_push_mb} MB at a time")
        changes.append(git.Change(target, data))
    n = len(changes)
    default_msg = f"Upload {changes[0].path.rsplit('/', 1)[-1]}" if n == 1 else f"Upload {n} files"
    sha = await run_in_threadpool(
        svc.commit_files, db, repo, user, branch=branch or None, changes=changes, message=message or default_msg, action="repo.upload"
    )
    db.commit()
    return {"commit": sha, "branch": branch or repo.default_branch, "files": [c.path for c in changes]}


@router.post("/{owner}/{name}/files")
def file_op(db: Db, user: Actor, owner: str, name: str, payload: FileOp) -> dict:
    repo = svc.get_writable(db, owner, name, user)
    path = svc.path_of(repo)
    target = git.check_path(payload.path, allow_empty=False)
    branch = payload.branch or repo.default_branch
    head = None if git.is_empty(path) else git.branch_sha(path, branch)
    exists = bool(head and git.object_type(path, head, target))
    changes: list[git.Change] = []
    if payload.action == "delete":
        if not exists:
            raise NotFound(f"{target} doesn't exist")
        changes.append(git.Change(target, None))
        default_msg = f"Delete {target}"
    else:
        if payload.content is None:
            raise Invalid("content is required")
        data = payload.content.encode()
        if payload.action == "create":
            if exists:
                raise Invalid(f"{target} already exists", errors=[{"loc": ["path"], "msg": "Already exists"}])
            default_msg = f"Create {target}"
        else:
            prev = git.check_path(payload.previous_path, allow_empty=False) if payload.previous_path else target
            if not head or git.object_type(path, head, prev) != "blob":
                raise NotFound(f"{prev} doesn't exist")
            if prev != target:
                if exists:
                    raise Invalid(f"{target} already exists", errors=[{"loc": ["path"], "msg": "Already exists"}])
                changes.append(git.Change(prev, None))
                default_msg = f"Rename {prev} to {target}"
            else:
                default_msg = f"Update {target}"
        changes.append(git.Change(target, data))
    sha = svc.commit_files(db, repo, user, branch=branch, changes=changes, message=payload.message or default_msg,
                           expected_head=payload.expected_head)
    db.commit()
    return {"commit": sha, "branch": branch, "path": target}


# ---------- people ----------


@users_router.get("/{username}")
def profile(db: Db, viewer: Viewer, username: str, page: Annotated[int, Query(ge=1, le=1000)] = 1,
            q: Annotated[str, Query(max_length=200)] = "", kind: RepoKind | None = None,
            sort: Literal["updated", "stars", "new", "name"] = "updated") -> dict:
    user = svc.user_by_username(db, username)
    own = viewer is not None and (viewer.id == user.id or svc.is_team(viewer))
    repos = svc.explore(db, owner=user, include_private=own, page=page, page_size=30, q=q, kind=kind, sort=sort)
    return {
        "user": {**(user.profile_data or {}), **svc.owner_out(user), "joinedAt": user.created_at.isoformat() if user.created_at else None},
        "isMe": viewer is not None and viewer.id == user.id,
        "repos": repos,
    }


@me_router.put("/username")
def set_username(db: Db, user: Actor, payload: UsernameIn) -> dict:
    svc.set_username(db, user, payload.username)
    try:
        db.commit()
    except IntegrityError:
        # Someone claimed the same name between the check and the commit; the unique index caught it
        db.rollback()
        raise Conflict("that username is taken", errors=[{"loc": ["username"], "msg": "Already taken"}]) from None
    return user_out(user)


@me_router.get("/stars")
def my_stars(db: Db, user: Actor) -> list[dict]:
    return svc.starred_by(db, user)


@me_router.get("/tokens")
def tokens(db: Db, user: Actor) -> list[dict]:
    return svc.list_tokens(db, user)


@me_router.post("/tokens", status_code=status.HTTP_201_CREATED)
def create_token(db: Db, user: Actor, payload: TokenIn) -> dict:
    raw, t = svc.create_token(db, user, name=payload.name, scope=payload.scope, days=payload.expires_in_days)
    db.commit()
    # The only time the token itself is shown
    return {**svc.token_out(t), "token": raw}


@me_router.delete("/tokens/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_token(db: Db, user: Actor, token_id: uuid.UUID) -> None:
    svc.revoke_token(db, user, token_id)
    db.commit()


# ---------- team: link a repo to a catalog item ----------


@admin_router.put("/{item_id}/repo")
def link_repo(db: Db, actor: Editor, item_id: uuid.UUID, payload: LinkIn) -> dict:
    item = db.get(ContentItem, item_id)
    if item is None:
        raise NotFound("item not found")
    repo = svc.link_catalog(db, item, payload.repo, actor)
    db.commit()
    return {"hostedRepo": f"{repo.owner.username}/{repo.name}" if repo else None}
