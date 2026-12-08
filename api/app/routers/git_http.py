"""Git's smart HTTP protocol, so `git clone`, `git pull` and `git push` work against our repos.

    GET  /git/<owner>/<repo>.git/info/refs?service=git-upload-pack|git-receive-pack
    POST /git/<owner>/<repo>.git/git-upload-pack     (clone, fetch)
    POST /git/<owner>/<repo>.git/git-receive-pack    (push)

Sign-in is HTTP Basic with an access token as the password (any username). Public repos can be
cloned without one. The request body is spooled to a temp file first, then handed to git, so a
slow client never ties up a git process and size limits are checked before git starts.
"""

import asyncio
import base64
import tempfile
import zlib
from collections.abc import AsyncIterator
from pathlib import Path
from typing import IO

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response, StreamingResponse

from app.config import get_settings
from app.db import SessionLocal
from app.models import Repository, TokenScope
from app.services import git
from app.services import repos as svc

router = APIRouter(prefix="/git", tags=["git"])

SERVICES = {"git-upload-pack": "upload-pack", "git-receive-pack": "receive-pack"}
REALM = 'Basic realm="Gradient Garage", charset="UTF-8"'
# Fetch negotiations are small; pushes are capped by REPO_MAX_PUSH_MB
UPLOAD_PACK_BODY_LIMIT = 64 * 1024 * 1024


class _Denied(Exception):
    def __init__(self, status: int, message: str):
        self.status = status
        self.message = message


def _token_from(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, value = authorization.partition(" ")
    if scheme.lower() == "bearer":
        return value.strip() or None
    if scheme.lower() != "basic":
        return None
    try:
        user, _, password = base64.b64decode(value.strip()).decode().partition(":")
    except (ValueError, UnicodeDecodeError):
        return None
    # Accept the token in either field, like most git hosts
    return (password or user) or None


def _authorize(owner: str, repo_name: str, authorization: str | None, write: bool) -> tuple[str, str]:
    """→ (repo id, repo folder). Raises _Denied with the HTTP status git should see."""
    if repo_name.endswith(".git"):
        repo_name = repo_name[:-4]
    with SessionLocal() as db:
        token = _token_from(authorization)
        who = svc.user_for_access_token(db, token) if token else None
        if token and who is None:
            raise _Denied(401, "invalid or expired access token")
        user, scope = who if who else (None, None)
        repo = svc.find(db, owner, repo_name)
        if repo is None or not svc.can_read(user, repo):
            # Ask for credentials first; once signed in, a hidden repo is simply "not found"
            raise _Denied(401 if user is None else 404, "repository not found")
        if write:
            if user is None:
                raise _Denied(401, "sign in with an access token to push")
            if not svc.can_write(user, repo):
                raise _Denied(403, "you don't have permission to push to this repository")
            if scope is not TokenScope.write:
                raise _Denied(403, "this access token is read-only; create one with write access to push")
        return str(repo.id), str(svc.path_of(repo))


def _after_push(repo_id: str) -> None:
    with SessionLocal() as db:
        repo = db.get(Repository, repo_id)
        if repo is not None:
            svc.refresh_after_push(repo)
            db.commit()


def _denied(e: _Denied) -> Response:
    headers = {"WWW-Authenticate": REALM} if e.status == 401 else {}
    return Response(e.message + "\n", status_code=e.status, media_type="text/plain", headers=headers)


def _pkt_line(text: str) -> bytes:
    data = text.encode()
    return f"{len(data) + 4:04x}".encode() + data


NO_CACHE = {"Cache-Control": "no-cache, max-age=0, must-revalidate", "Pragma": "no-cache", "Expires": "Fri, 01 Jan 1980 00:00:00 GMT"}


@router.get("/{owner}/{repo}/info/refs")
async def info_refs(request: Request, owner: str, repo: str, service: str = "") -> Response:
    if service not in SERVICES:
        # "Dumb" HTTP isn't supported; every modern git client uses the smart protocol
        return Response("smart HTTP only; please update git\n", status_code=403, media_type="text/plain")
    try:
        _, folder = await run_in_threadpool(_authorize, owner, repo, request.headers.get("authorization"), service == "git-receive-pack")
    except _Denied as e:
        return _denied(e)
    cmd, env = git.service_command(Path(folder), SERVICES[service], advertise=True)
    proc = await asyncio.create_subprocess_exec(*cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=env)
    out, err = await proc.communicate()
    if proc.returncode != 0:
        return Response("git error\n", status_code=500, media_type="text/plain")
    body = _pkt_line(f"# service={service}\n") + b"0000" + out
    return Response(body, media_type=f"application/x-{service}-advertisement", headers=NO_CACHE)


async def _spool_body(request: Request, limit: int) -> IO[bytes] | None:
    """Request body (gunzipped if needed) in a temp file, or None if it's over `limit`."""
    gz = request.headers.get("content-encoding", "").lower() in ("gzip", "x-gzip")
    inflater = zlib.decompressobj(16 + zlib.MAX_WBITS) if gz else None
    f = tempfile.TemporaryFile()
    size = 0
    async for chunk in request.stream():
        data = inflater.decompress(chunk) if inflater else chunk
        size += len(data)
        if size > limit:
            f.close()
            return None
        f.write(data)
    if inflater:
        f.write(inflater.flush())
    f.seek(0)
    return f


async def _rpc(request: Request, owner: str, repo: str, service: str) -> Response:
    write = service == "git-receive-pack"
    try:
        repo_id, folder = await run_in_threadpool(_authorize, owner, repo, request.headers.get("authorization"), write)
    except _Denied as e:
        return _denied(e)
    s = get_settings()
    # A little over the pack limit: git itself reports receive.maxInputSize nicely
    limit = s.repo_max_push_mb * 1024 * 1024 + 1024 * 1024 if write else UPLOAD_PACK_BODY_LIMIT
    body = await _spool_body(request, limit)
    if body is None:
        return Response(f"push is larger than {s.repo_max_push_mb} MB\n", status_code=413, media_type="text/plain")
    cmd, env = git.service_command(Path(folder), SERVICES[service], advertise=False)
    proc = await asyncio.create_subprocess_exec(*cmd, stdin=body, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, env=env)
    body.close()  # the child has its own handle

    async def stream() -> AsyncIterator[bytes]:
        try:
            assert proc.stdout
            while chunk := await proc.stdout.read(64 * 1024):
                yield chunk
            await proc.wait()
        finally:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
            elif write:
                await run_in_threadpool(_after_push, repo_id)

    return StreamingResponse(stream(), media_type=f"application/x-{service}-result", headers=NO_CACHE)


@router.post("/{owner}/{repo}/git-upload-pack")
async def upload_pack(request: Request, owner: str, repo: str) -> Response:
    return await _rpc(request, owner, repo, "git-upload-pack")


@router.post("/{owner}/{repo}/git-receive-pack")
async def receive_pack(request: Request, owner: str, repo: str) -> Response:
    return await _rpc(request, owner, repo, "git-receive-pack")
