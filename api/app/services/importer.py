"""Import a repository from GitHub, GitLab, Hugging Face or an allowed self-hosted server.

The whole design and its threat model are in docs/import-plan.md. In short:
- the member's URL is parsed and checked against a host allowlist; git only ever sees a URL we built;
- git fetches (https only, no redirects, no credentials helper, branches + tags only) into a new bare
  repo in REPOS_DIR/.imports/<job>.git, under a size / time watchdog. No checkout, no hooks, no submodules;
- the result is checked (refs, file sizes, LFS) and only then becomes a Repository, by an atomic rename.
"""

import base64
import ipaddress
import logging
import os
import re
import shutil
import signal
import socket
import subprocess
import tempfile
import threading
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import timedelta
from pathlib import Path
from urllib.parse import quote, urlsplit

import httpx
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal
from app.errors import AppError, Conflict, Forbidden, Invalid, NotFound
from app.models import ACTIVE_IMPORT, ImportStatus, ProviderConnection, RepoImport, RepoKind, Repository, User, Visibility
from app.services import git, secretbox
from app.services import repos as repos_svc
from app.services.auth import TooManyAttempts, now
from app.services.history import audit

log = logging.getLogger("gradient_garage.importer")

PROVIDER_HOSTS = {"github.com": "github", "gitlab.com": "gitlab", "huggingface.co": "huggingface"}
HOST_ALIASES = {"www.github.com": "github.com", "www.gitlab.com": "gitlab.com", "hf.co": "huggingface.co", "www.huggingface.co": "huggingface.co"}
PROVIDER_LABEL = {"github": "GitHub", "gitlab": "GitLab", "huggingface": "Hugging Face", "git": "Git server"}
# One path segment of an owner, group or repo name. "." / ".." are refused separately.
SEG_RE = re.compile(r"^[A-Za-z0-9_.][A-Za-z0-9_.-]{0,99}$")
LOCAL_HOSTS = {"127.0.0.1", "localhost"}
# The user name git sends with an access token (HTTP Basic); only the token matters to each provider
TOKEN_USER = {"github": "x-access-token", "gitlab": "oauth2", "huggingface": "user", "git": "oauth2"}
TOKEN_RE = re.compile(r"^[\x21-\x7e]{8,500}$")

# Historic commit-metadata quirks that plenty of real repos have: warn instead of refusing.
# Everything security-relevant (.gitmodules, .git / .. paths, NULs, bad trees) stays an error.
FSCK_RELAXED = (
    "badDate", "badDateOverflow", "badEmail", "badName", "badTimezone", "missingEmail", "missingNameBeforeEmail",
    "missingSpaceBeforeDate", "missingSpaceBeforeEmail", "zeroPaddedDate", "zeroPaddedFilemode",
)
PREFLIGHT_TIMEOUT = 30
API_TIMEOUT = 10.0
API_MAX_BYTES = 2 * 1024 * 1024
HEARTBEAT_SECONDS = 2.0
# A running job whose heartbeat is older than this was interrupted (server restart, crash)
STALE_AFTER = timedelta(minutes=2)
PREVIEWS_PER_HOUR = 60
ADVISORY_LOCK = 0x6767_1A77  # serialises job claims across API processes


class ImportFailed(AppError):
    """A reason shown to the member. Never contains credentials."""

    status_code = 422


class _Canceled(Exception):
    pass


# ---------- sources ----------


@dataclass(frozen=True)
class Source:
    provider: str  # github | gitlab | huggingface | git
    host: str
    port: int | None
    path: str  # owner/repo, group/sub/repo, datasets/owner/repo
    clone_url: str
    web_url: str
    name: str  # suggested repo name here
    kind: RepoKind  # suggested kind
    local: bool = False

    @property
    def label(self) -> str:
        return PROVIDER_LABEL[self.provider]

    @property
    def origin(self) -> str:
        return self.clone_url[: self.clone_url.index("/", len("https://"))]


@dataclass(frozen=True)
class Auth:
    """An access token for a private source. Never put in a URL, a command line or a log."""

    token: str
    kind: str  # token (pasted) | connection

    def __repr__(self) -> str:  # keep it out of tracebacks and logs
        return f"Auth(kind={self.kind!r}, token=***)"


def gitlab_self_hosted() -> dict[str, tuple[str, str]]:
    """GITLAB_SELF_HOSTED: {host: (client_id, client_secret)}."""
    out: dict[str, tuple[str, str]] = {}
    for entry in get_settings().gitlab_self_hosted.split(","):
        host, _, cred = entry.strip().partition("=")
        cid, _, secret = cred.partition(":")
        host = host.strip().lower().rstrip(".")
        if host and cid.strip() and secret.strip():
            out[host] = (cid.strip(), secret.strip())
    return out


def extra_hosts() -> set[str]:
    hosts = {h.strip().lower().rstrip(".") for h in get_settings().import_extra_hosts.split(",") if h.strip()}
    return hosts | set(gitlab_self_hosted())


def allowed_hosts_text() -> str:
    return ", ".join(["github.com", "gitlab.com", "huggingface.co", *sorted(extra_hosts())])


def _suggest_name(seg: str) -> str:
    name = re.sub(r"[^A-Za-z0-9_.-]+", "-", seg).lstrip(".-")[:100]
    if not name or name.lower().endswith(".git"):
        name = (name[:-4] if name else "") or "imported-repo"
    return name


def parse_source(raw: str) -> Source:
    """Validate a pasted address and return the canonical source. Raises Invalid with a readable reason."""
    s = get_settings()
    raw = (raw or "").strip()
    if not raw:
        raise Invalid("paste the address of the repository", errors=[{"loc": ["url"], "msg": "Required"}])
    if len(raw) > 500 or not raw.isascii() or any(ord(c) < 33 or ord(c) == 127 for c in raw):
        raise Invalid("that doesn't look like a repository address", errors=[{"loc": ["url"], "msg": "Paste the https:// address"}])
    if raw.startswith("git@") or raw.lower().startswith(("ssh://", "git://", "file:", "ext::")):
        raise Invalid("only https:// addresses can be imported", errors=[{"loc": ["url"], "msg": "Use the https:// address"}])
    if "://" not in raw:
        raw = "https://" + raw
    u = urlsplit(raw)
    if "@" in u.netloc:
        raise Invalid("remove the user name or token from the address", errors=[{"loc": ["url"], "msg": "No user name or token in the address"}])
    host = (u.hostname or "").lower().rstrip(".")
    try:
        port = u.port
    except ValueError:
        raise Invalid("that address has an invalid port", errors=[{"loc": ["url"], "msg": "Invalid port"}]) from None
    scheme = u.scheme.lower()
    local = s.import_allow_local and host in LOCAL_HOSTS
    if local:
        if scheme not in ("http", "https"):
            raise Invalid("only http(s) addresses can be imported", errors=[{"loc": ["url"], "msg": "Use an http(s) address"}])
    else:
        if scheme != "https":
            raise Invalid("only https:// addresses can be imported", errors=[{"loc": ["url"], "msg": "Use the https:// address"}])
        if port not in (None, 443):
            raise Invalid("only the standard https port can be used", errors=[{"loc": ["url"], "msg": "Remove the port"}])
        port = None
        host = HOST_ALIASES.get(host, host)
        if host not in PROVIDER_HOSTS and host not in extra_hosts():
            raise Invalid(
                f"imports from {host or 'that address'} aren't allowed. Supported: {allowed_hosts_text()}",
                errors=[{"loc": ["url"], "msg": "This host isn't supported"}],
            )
    if "%" in u.path or "\\" in u.path:
        raise Invalid("that doesn't look like a repository address", errors=[{"loc": ["url"], "msg": "Unexpected characters"}])
    segs = [p for p in u.path.split("/") if p]
    provider = "git" if local else PROVIDER_HOSTS.get(host) or ("gitlab" if host in gitlab_self_hosted() else "git")
    kind = RepoKind.code

    if provider == "github":
        segs = segs[:2]
    elif provider == "huggingface":
        prefix = segs[0] if segs and segs[0] in ("datasets", "spaces") else ""
        rest = segs[1:] if prefix else segs
        if len(rest) < 2:
            raise Invalid("use the full Hugging Face address, like huggingface.co/owner/name", errors=[{"loc": ["url"], "msg": "Use owner/name"}])
        segs = ([prefix] if prefix else []) + rest[:2]
        kind = {"datasets": RepoKind.dataset, "spaces": RepoKind.code}.get(prefix, RepoKind.model)
    else:  # GitLab and other servers: groups can nest; "/-/" starts GitLab's own pages (tree, blob…)
        if "-" in segs:
            segs = segs[: segs.index("-")]
        if len(segs) > 20:
            raise Invalid("that address is too deep to be a repository", errors=[{"loc": ["url"], "msg": "Unexpected path"}])
    if segs:
        segs[-1] = segs[-1][:-4] if segs[-1].lower().endswith(".git") else segs[-1]
    owner_parts = segs[1:] if provider == "huggingface" and segs and segs[0] in ("datasets", "spaces") else segs
    if len(owner_parts) < 2:
        raise Invalid("paste the address of a repository, like https://github.com/owner/name", errors=[{"loc": ["url"], "msg": "Use owner/name"}])
    for p in segs:
        if p in (".", "..") or not SEG_RE.match(p):
            raise Invalid(f"“{p}” isn't a valid owner or repository name", errors=[{"loc": ["url"], "msg": "Invalid name in the address"}])

    path = "/".join(segs)
    origin = f"{scheme}://{host}" + (f":{port}" if port else "")
    web_url = f"{origin}/{path}"
    # Hugging Face documents clone URLs without .git; GitHub/GitLab accept both
    clone_url = web_url if provider == "huggingface" else f"{web_url}.git"
    return Source(provider=provider, host=host, port=port, path=path, clone_url=clone_url, web_url=web_url,
                  name=_suggest_name(segs[-1]), kind=kind, local=local)


# ---------- network safety ----------


_git_version: tuple[int, ...] | None = None


def git_version() -> tuple[int, ...]:
    global _git_version
    if _git_version is None:
        out = subprocess.run(["git", "--version"], capture_output=True, text=True, env=git._env()).stdout
        m = re.search(r"(\d+)\.(\d+)(?:\.(\d+))?", out)
        _git_version = tuple(int(x or 0) for x in m.groups()) if m else (0, 0, 0)
    return _git_version


def can_pin_dns() -> bool:
    return git_version() >= (2, 37)


def resolve_public(src: Source) -> str | None:
    """The address git will connect to, after checking every address of the host is public.

    Returns an IP to pin (so DNS can't change between this check and git's own lookup) or None when
    pinning isn't needed/possible. Extra hosts need pinning; local test sources skip all of this."""
    if src.local:
        return None
    try:
        infos = socket.getaddrinfo(src.host, 443, type=socket.SOCK_STREAM)
    except OSError:
        raise ImportFailed(f"couldn't find the server {src.host}") from None
    ips = sorted({i[4][0].split("%")[0] for i in infos})
    for ip in ips:
        a = ipaddress.ip_address(ip)
        if not a.is_global or a.is_multicast or a.is_reserved:
            raise ImportFailed(f"{src.host} points to a private or reserved network address, so it can't be imported from")
    if not ips:
        raise ImportFailed(f"couldn't find the server {src.host}")
    if src.provider == "git" and not can_pin_dns():
        raise ImportFailed("imports from self-hosted servers need git 2.37 or newer on this server; ask the site team")
    return ips[0] if can_pin_dns() else None


def net_config(src: Source, pin_ip: str | None) -> list[str]:
    """git -c options for talking to a remote: https only, no redirects, stall detection, object checks."""
    cfg = list(git.BASE_CONFIG)  # includes protocol.allow=never and hooksPath=/dev/null
    opts = [
        "protocol.https.allow=always",
        "http.followRedirects=false",
        "http.sslVerify=true",
        "http.lowSpeedLimit=1000",
        "http.lowSpeedTime=60",
        "credential.helper=",
        "fetch.fsckObjects=true",
        "transfer.fsckObjects=true",
        "fetch.recurseSubmodules=false",
        "submodule.recurse=false",
        "pack.threads=2",
        *(f"fetch.fsck.{m}=warn" for m in FSCK_RELAXED),
    ]
    if src.local:
        opts.append("protocol.http.allow=always")
    if pin_ip:
        ip = f"[{pin_ip}]" if ":" in pin_ip else pin_ip
        opts.append(f"http.curloptResolve={src.host}:443:{ip}")
    for o in opts:
        cfg += ["-c", o]
    return cfg


_URL_USERINFO = re.compile(r"(\w+://)[^/@\s]+@")
_AUTH_HEADER = re.compile(r"(?i)authorization:[^\n]*")


def scrub(text: str, secrets: tuple[str, ...] = ()) -> str:
    """Remove anything credential-like from git output before it is stored or shown."""
    for s in secrets:
        if s:
            text = text.replace(s, "***")
            for v in (s, *(f"{u}:{s}" for u in set(TOKEN_USER.values()))):
                text = text.replace(base64.b64encode(v.encode()).decode(), "***")
    text = _URL_USERINFO.sub(r"\1", text)
    return _AUTH_HEADER.sub("Authorization: ***", text)


def friendly(stderr: str, src: Source, auth: Auth | None = None) -> str:
    """Turn git's stderr into a sentence for the member."""
    s = scrub(stderr, (auth.token,) if auth else ())
    low = s.lower()
    if any(k in low for k in ("could not read username", "authentication failed", "repository not found", "returned error: 401",
                              "returned error: 403", "returned error: 404", "not found")):
        if auth and auth.kind == "connection":
            return (f"Your connected {src.label} account can't read this repository. On GitHub, add it to the repositories "
                    "Gradient Garage may read; on GitLab you need at least Reporter access.")
        if auth:
            return f"The token doesn't give read access to this repository on {src.label}, or it has expired. Check the address and the token."
        return (f"Repository not found on {src.label}, or it's private. Check the address. For a private repository, "
                "connect your account or add a read-only access token.")
    if any(k in low for k in ("returned error: 301", "returned error: 302", "returned error: 307", "returned error: 308", "redirect")):
        return "The server sent the request somewhere else (the repository may have been renamed or moved). Paste its current address."
    if "could not resolve host" in low:
        return f"Couldn't reach {src.host}."
    if "ssl" in low or "certificate" in low:
        return f"Couldn't verify the HTTPS certificate of {src.host}."
    if "too slow" in low or "timed out" in low:
        return "The download stalled. Try again later."
    if "fsck" in low or "error in object" in low or "object file" in low:
        line = next((ln for ln in s.splitlines() if "error" in ln.lower()), s.strip().splitlines()[-1] if s.strip() else "")
        return f"The repository contains malformed git objects and was refused: {line.strip()[:300]}"
    lines = [ln.strip() for ln in s.splitlines() if ln.strip()]
    return f"git couldn't fetch the repository: {lines[-1][:300] if lines else 'unknown error'}"


def auth_env(src: Source, auth: Auth | None) -> dict[str, str] | None:
    """The token as an HTTP header, given to git through environment variables (not `-c`, which `ps` shows)
    and only for this source's server."""
    if auth is None:
        return None
    basic = base64.b64encode(f"{TOKEN_USER[src.provider]}:{auth.token}".encode()).decode()
    return {
        "GIT_CONFIG_COUNT": "1",
        "GIT_CONFIG_KEY_0": f"http.{src.origin}/.extraHeader",
        "GIT_CONFIG_VALUE_0": f"Authorization: Basic {basic}",
    }


def check_token(token: str | None) -> str | None:
    token = (token or "").strip()
    if not token:
        return None
    if not TOKEN_RE.match(token):
        raise Invalid("that doesn't look like an access token", errors=[{"loc": ["token"], "msg": "Paste the token without spaces"}])
    if not secretbox.enabled():
        raise secretbox.SecretsOff("private imports are switched off on this server (no IMPORT_SECRET_KEY)")
    return token


def resolve_auth(db: Session, user: User, src: Source, token: str | None, use_connection: bool) -> Auth | None:
    """A pasted token wins; otherwise the member's connected account for this server, when asked for."""
    token = check_token(token)
    if token:
        return Auth(token, "token")
    if not use_connection:
        return None
    from app.services import connections  # avoids an import cycle

    conn = db.scalar(select(ProviderConnection).where(ProviderConnection.user_id == user.id, ProviderConnection.host == src.host))
    if conn is None:
        raise Invalid(f"connect your {src.label} account first", errors=[{"loc": ["connection"], "msg": "Not connected"}])
    return Auth(connections.access_token(db, conn), "connection")


# ---------- preflight ----------


@dataclass
class RemoteInfo:
    head: str | None
    branches: list[str]
    tags: int


def ls_remote(src: Source, pin_ip: str | None, auth: Auth | None = None) -> RemoteInfo:
    cmd = ["git", *net_config(src, pin_ip), "ls-remote", "--symref", "--end-of-options", src.clone_url,
           "HEAD", "refs/heads/*", "refs/tags/*"]
    try:
        p = subprocess.run(cmd, capture_output=True, env=git._env(auth_env(src, auth)), timeout=PREFLIGHT_TIMEOUT)
    except subprocess.TimeoutExpired:
        raise ImportFailed(f"{src.host} didn't answer in time. Try again later.") from None
    if p.returncode != 0:
        raise ImportFailed(friendly(p.stderr.decode(errors="replace"), src, auth))
    if len(p.stdout) > 16 * 1024 * 1024:
        raise ImportFailed("this repository has too many branches and tags to import")
    head, branches, tags = None, [], 0
    for line in p.stdout.decode(errors="replace").splitlines():
        if line.startswith("ref: ") and line.endswith("\tHEAD"):
            target = line[5:-5]
            head = target.removeprefix("refs/heads/") if target.startswith("refs/heads/") else None
            continue
        _, _, ref = line.partition("\t")
        if ref.endswith("^{}"):
            continue
        if ref.startswith("refs/heads/"):
            branches.append(ref.removeprefix("refs/heads/"))
        elif ref.startswith("refs/tags/"):
            tags += 1
    limit = get_settings().import_max_refs
    if len(branches) + tags > limit:
        raise ImportFailed(f"this repository has {len(branches) + tags} branches and tags; the limit is {limit}")
    return RemoteInfo(head=head, branches=branches, tags=tags)


def _api_get(url: str, headers: dict[str, str] | None = None, params: dict | None = None) -> tuple[int, dict | None]:
    """GET a provider API (fixed hosts only). Returns (status, json) or (0, None) on network trouble."""
    try:
        with httpx.Client(timeout=API_TIMEOUT, follow_redirects=False, trust_env=False) as c:
            r = c.get(url, headers={"Accept": "application/json", "User-Agent": "gradient-garage-import", **(headers or {})}, params=params)
    except httpx.HTTPError:
        return 0, None
    if len(r.content) > API_MAX_BYTES:
        return r.status_code, None
    try:
        data = r.json()
    except ValueError:
        return r.status_code, None
    return r.status_code, data if isinstance(data, dict) else None


def provider_meta(src: Source, auth: Auth | None = None) -> dict:
    """Best-effort facts from the provider's API: description, private, size, default branch.
    Never required: git itself decides whether the repo can be read."""
    meta: dict = {}
    if src.local:
        return {"description": "", "default_branch": None}
    bearer = {"Authorization": f"Bearer {auth.token}"} if auth else None
    if src.provider == "github":
        token = get_settings().github_token
        if not bearer and token:
            bearer = {"Authorization": f"Bearer {token}"}
        status, data = _api_get(f"https://api.github.com/repos/{src.path}", bearer)
        if status in (301, 302, 307, 308):
            raise ImportFailed("this repository was renamed or moved on GitHub. Paste its current address.")
        if status == 200 and data:
            meta = {"description": data.get("description"), "private": data.get("private"),
                    "size_bytes": int(data["size"]) * 1024 if isinstance(data.get("size"), int) else None,
                    "default_branch": data.get("default_branch"), "name": data.get("name")}
    elif src.provider == "gitlab":
        status, data = _api_get(f"https://{src.host}/api/v4/projects/{quote(src.path, safe='')}", bearer)
        if status == 200 and data:
            meta = {"description": data.get("description"), "private": data.get("visibility") not in (None, "public"),
                    "default_branch": data.get("default_branch"), "name": data.get("path")}
            stats = data.get("statistics")
            if isinstance(stats, dict) and isinstance(stats.get("repository_size"), int):
                meta["size_bytes"] = stats["repository_size"]
    elif src.provider == "huggingface":
        kind = src.path.split("/", 1)[0] if src.path.startswith(("datasets/", "spaces/")) else "models"
        repo_id = src.path.split("/", 1)[1] if kind != "models" else src.path
        status, data = _api_get(f"https://huggingface.co/api/{kind}/{repo_id}", bearer)
        if status in (301, 302, 307, 308):
            raise ImportFailed("this repository was renamed or moved on Hugging Face. Paste its current address.")
        if status == 200 and data:
            card = data.get("cardData") if isinstance(data.get("cardData"), dict) else {}
            used = data.get("usedStorage")
            meta = {"description": card.get("description") or card.get("pretty_name"), "private": data.get("private"),
                    "size_bytes": int(used) if isinstance(used, int) else None}
    # Untrusted text: keep it plain and short
    if not isinstance(meta.get("description"), str):
        meta["description"] = ""
    meta["description"] = " ".join(meta["description"].split())[:2000]
    if not isinstance(meta.get("default_branch"), str):
        meta["default_branch"] = None
    return meta


def max_bytes() -> int:
    return int(get_settings().import_max_mb * 1024 * 1024)


def _mb(n: int) -> str:
    return f"{n / 1048576:.1f} MB" if n < 1024**3 else f"{n / 1024**3:.2f} GB"


def check_size(size: int | None) -> None:
    if size and size > max_bytes():
        raise ImportFailed(f"this repository is about {_mb(size)}; repositories up to {_mb(max_bytes())} can be imported")


# ---------- who may import ----------


def check_member(user: User) -> None:
    if not user.email_verified_at:
        raise Forbidden("confirm your email address before importing repositories")
    if not user.username:
        raise Invalid("choose a username first", errors=[{"loc": ["username"], "msg": "Choose a username first"}])


_previews: dict[uuid.UUID, deque] = defaultdict(deque)
_previews_lock = threading.Lock()


def _preview_rate(user: User) -> None:
    """In-memory limit per API process; previews make outgoing requests for the member."""
    t = time.monotonic()
    with _previews_lock:
        q = _previews[user.id]
        while q and t - q[0] > 3600:
            q.popleft()
        if len(q) >= PREVIEWS_PER_HOUR:
            raise TooManyAttempts("too many lookups; try again in a while")
        q.append(t)


def preview(db: Session, user: User, url: str, token: str | None = None, use_connection: bool = False) -> dict:
    check_member(user)
    _preview_rate(user)
    src = parse_source(url)
    auth = resolve_auth(db, user, src, token, use_connection)
    pin = resolve_public(src)
    meta = provider_meta(src, auth)
    check_size(meta.get("size_bytes"))
    remote = ls_remote(src, pin, auth)
    name = _suggest_name(meta["name"]) if isinstance(meta.get("name"), str) else src.name
    return {
        "provider": src.provider,
        "providerLabel": src.label,
        "sourceUrl": src.web_url,
        "sourceName": src.path,
        "name": name,
        "kind": src.kind.value,
        "description": meta["description"],
        "private": bool(meta.get("private")),
        "sizeBytes": meta.get("size_bytes"),
        "defaultBranch": remote.head or meta.get("default_branch"),
        "branches": len(remote.branches),
        "tags": remote.tags,
        "empty": not remote.branches,
        "maxMb": get_settings().import_max_mb,
        "auth": auth.kind if auth else None,
    }


# ---------- jobs: create / read / cancel ----------


def job_out(job: RepoImport, db: Session | None = None) -> dict:
    repo = None
    if job.repo_id and db is not None:
        r = db.get(Repository, job.repo_id)
        if r is not None:
            repo = {"fullName": f"{r.owner.username}/{r.name}"}
    return {
        "id": str(job.id),
        "status": job.status.value,
        "phase": job.phase,
        "provider": job.provider,
        "providerLabel": PROVIDER_LABEL.get(job.provider, job.provider),
        "sourceUrl": job.source_url,
        "sourceName": job.source_name,
        "name": job.target_name,
        "kind": job.kind.value,
        "visibility": job.visibility.value,
        "auth": job.auth or None,
        "bytesReceived": job.bytes_received,
        "maxBytes": max_bytes(),
        "error": job.error or None,
        "warnings": job.warnings or [],
        "repo": repo,
        "createdAt": job.created_at.isoformat() if job.created_at else None,
        "startedAt": job.started_at.isoformat() if job.started_at else None,
        "finishedAt": job.finished_at.isoformat() if job.finished_at else None,
    }


def create_job(db: Session, user: User, *, url: str, name: str, kind: RepoKind, visibility: Visibility, description: str,
               confirm_rights: bool, token: str | None = None, use_connection: bool = False) -> RepoImport:
    check_member(user)
    src = parse_source(url)
    name = repos_svc.check_repo_name(name)
    auth = resolve_auth(db, user, src, token, use_connection)
    s = get_settings()
    if visibility is Visibility.public and not confirm_rights:
        raise Invalid("confirm you have the right to publish this code", errors=[{"loc": ["confirmRights"], "msg": "Required for public repositories"}])
    if (db.scalar(select(func.count()).where(Repository.owner_id == user.id)) or 0) >= s.repo_max_per_user:
        raise Conflict(f"you've reached the limit of {s.repo_max_per_user} repositories")
    if repos_svc.find(db, user.username, name):
        raise Conflict(f"you already have a repository named {name}", errors=[{"loc": ["name"], "msg": "You already have one with this name"}])
    # Serialise this member's job creation so two quick submits can't both pass the checks below
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    if db.scalar(select(func.count()).where(RepoImport.user_id == user.id, RepoImport.status.in_(ACTIVE_IMPORT))):
        raise Conflict("you already have an import in progress; wait for it to finish or cancel it")
    since = now() - timedelta(hours=24)
    if (db.scalar(select(func.count()).where(RepoImport.user_id == user.id, RepoImport.created_at > since)) or 0) >= s.import_daily_limit:
        raise TooManyAttempts(f"you can start {s.import_daily_limit} imports per day; try again tomorrow")
    job_id = uuid.uuid4()
    job = RepoImport(
        id=job_id, user_id=user.id, provider=src.provider, source_url=src.web_url, clone_url=src.clone_url, source_name=src.path,
        target_name=name, kind=kind, visibility=visibility, description=description.strip()[:2000],
        status=ImportStatus.queued, phase="", warnings=[], auth=auth.kind if auth else "",
        # Bound to this job: the ciphertext is useless in any other row
        token_enc=secretbox.encrypt(auth.token, f"job:{job_id}") if auth else None,
    )
    db.add(job)
    db.flush()
    db.refresh(job)
    return job


def get_job(db: Session, user: User, job_id: uuid.UUID) -> RepoImport:
    job = db.get(RepoImport, job_id)
    # Someone else's job looks the same as a missing one
    if job is None or job.user_id != user.id:
        raise NotFound("import not found")
    return job


def list_jobs(db: Session, user: User, limit: int = 20) -> list[RepoImport]:
    return list(db.scalars(select(RepoImport).where(RepoImport.user_id == user.id).order_by(RepoImport.created_at.desc()).limit(limit)))


def cancel_job(db: Session, user: User, job_id: uuid.UUID) -> RepoImport:
    job = db.scalar(select(RepoImport).where(RepoImport.id == job_id).with_for_update())
    if job is None or job.user_id != user.id:
        raise NotFound("import not found")
    if job.status in ACTIVE_IMPORT:
        # A running job notices within a couple of seconds, stops git and removes its folder
        job.status = ImportStatus.canceled
        job.finished_at = now()
        job.token_enc = None
    return job


# ---------- the worker ----------


def imports_dir() -> Path:
    d = git.repos_root() / ".imports"
    d.mkdir(exist_ok=True)
    return d


def work_dir(job_id) -> Path:
    return imports_dir() / f"{job_id}.git"


def _rm_work(path: Path) -> None:
    if path.parent == imports_dir() and path.exists():
        shutil.rmtree(path, ignore_errors=True)


def dir_size(path: Path) -> int:
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            try:
                total += os.lstat(os.path.join(root, f)).st_size
            except OSError:
                pass  # git removes temp files while we look
    return total


def claim(db: Session) -> uuid.UUID | None:
    """Take the oldest queued job if fewer than IMPORT_CONCURRENCY are running (across all processes)."""
    db.execute(select(func.pg_advisory_xact_lock(ADVISORY_LOCK)))
    running = db.scalar(select(func.count()).where(RepoImport.status == ImportStatus.running)) or 0
    if running >= get_settings().import_concurrency:
        db.rollback()
        return None
    job = db.scalar(
        select(RepoImport).where(RepoImport.status == ImportStatus.queued).order_by(RepoImport.created_at)
        .limit(1).with_for_update(skip_locked=True)
    )
    if job is None:
        db.rollback()
        return None
    t = now()
    job.status, job.phase, job.started_at, job.heartbeat_at = ImportStatus.running, "preflight", t, t
    db.commit()
    return job.id


def run_next() -> uuid.UUID | None:
    """Claim and run one job in this thread. Returns its id, or None when there was nothing to do."""
    with SessionLocal() as db:
        job_id = claim(db)
    if job_id is not None:
        run_job(job_id)
    return job_id


def _beat(job_id: uuid.UUID, size: int, phase: str | None = None) -> ImportStatus | None:
    """Heartbeat + progress; returns the job's status (None if the job is gone)."""
    values: dict = {"heartbeat_at": now(), "bytes_received": size}
    if phase:
        values["phase"] = phase
    with SessionLocal() as db:
        status = db.scalar(
            update(RepoImport).where(RepoImport.id == job_id, RepoImport.status == ImportStatus.running)
            .values(**values).returning(RepoImport.status)
        )
        if status is None:
            status = db.scalar(select(RepoImport.status).where(RepoImport.id == job_id))
        db.commit()
    return status


def _kill(proc: subprocess.Popen) -> None:
    try:
        os.killpg(proc.pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        pass
    proc.wait()


def _fetch(job_id: uuid.UUID, src: Source, pin: str | None, work: Path, auth: Auth | None = None) -> None:
    s = get_settings()
    cmd = ["git", *net_config(src, pin), f"--git-dir={work}", "fetch", "--quiet", "--no-tags", "--no-write-fetch-head",
           "--no-recurse-submodules", "--end-of-options", src.clone_url, "+refs/heads/*:refs/heads/*", "+refs/tags/*:refs/tags/*"]
    cap = max_bytes()
    deadline = time.monotonic() + s.import_timeout_minutes * 60
    last_beat = 0.0
    with tempfile.TemporaryFile() as err:
        proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=err, env=git._env(auth_env(src, auth)),
                                start_new_session=True)
        try:
            while proc.poll() is None:
                time.sleep(0.25)
                size = dir_size(work)
                if size > cap:
                    _kill(proc)
                    raise ImportFailed(f"this repository is larger than {_mb(cap)}, the most that can be imported")
                if time.monotonic() > deadline:
                    _kill(proc)
                    raise ImportFailed(f"the import took longer than {s.import_timeout_minutes:g} minutes and was stopped")
                if time.monotonic() - last_beat >= HEARTBEAT_SECONDS:
                    last_beat = time.monotonic()
                    if _beat(job_id, size) is not ImportStatus.running:
                        _kill(proc)
                        raise _Canceled()
        finally:
            if proc.poll() is None:
                _kill(proc)
        if proc.returncode != 0:
            err.seek(0)
            raise ImportFailed(friendly(err.read(64 * 1024).decode(errors="replace"), src, auth))


def _big_files(work: Path) -> list[str]:
    """Files over REPO_MAX_FILE_MB anywhere in history, as 'path (12.3 MB)'. Streams, so huge repos are fine."""
    limit = get_settings().repo_max_file_mb * 1024 * 1024
    big: dict[str, int] = {}
    cmd = ["git", *git.BASE_CONFIG, f"--git-dir={work}", "cat-file", "--batch-all-objects", "--batch-check=%(objecttype) %(objectsize) %(objectname)"]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=git._env()) as p:
        for line in p.stdout:
            kind, size, sha = line.decode().split()
            if kind == "blob" and int(size) > limit:
                big[sha] = int(size)
    if not big:
        return []
    names: dict[str, str] = {}
    cmd = ["git", *git.BASE_CONFIG, f"--git-dir={work}", "rev-list", "--objects", "--all"]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=git._env()) as p:
        for line in p.stdout:
            sha, _, name = line.decode(errors="replace").rstrip("\n").partition(" ")
            if sha in big and sha not in names:
                names[sha] = name or sha[:12]
    return sorted(f"{names.get(sha, sha[:12])} ({_mb(size)})" for sha, size in big.items())


def _blob_at(work: Path, branch: str, path: str) -> bytes | None:
    try:
        return git.git(work, "cat-file", "blob", f"refs/heads/{branch}:{path}", ok_codes=(0,)) or None
    except git.GitError:
        return None


def _check(job_id: uuid.UUID, work: Path, remote: RemoteInfo, meta: dict) -> tuple[str, list[str]]:
    """After the fetch: refs, sizes, large files, LFS; returns (default branch, warnings)."""
    s = get_settings()
    refs = git.refs(work)
    if len(refs) > s.import_max_refs:
        raise ImportFailed(f"this repository has {len(refs)} branches and tags; the limit is {s.import_max_refs}")
    size = git.size_bytes(work)
    if size > max_bytes():
        raise ImportFailed(f"this repository is {_mb(size)}; repositories up to {_mb(max_bytes())} can be imported")
    _beat(job_id, size, "checking")
    big = _big_files(work)
    if big:
        more = f" and {len(big) - 10} more" if len(big) > 10 else ""
        raise ImportFailed(
            f"files over {s.repo_max_file_mb} MB aren't supported yet (large-file support is coming): " + ", ".join(big[:10]) + more
        )
    branches = [r.name for r in refs if r.kind == "branch"]
    warnings: list[str] = []
    if not branches:
        warnings.append("The repository is empty.")
        return "main", warnings
    pick = next((b for b in (remote.head, meta.get("default_branch"), "main", "master") if b and b in branches), sorted(branches)[0])
    branch = git.check_branch(pick)
    git.set_head(work, branch)
    attrs = _blob_at(work, branch, ".gitattributes")
    if attrs and b"filter=lfs" in attrs:
        warnings.append("This repository uses Git LFS. Files stored in LFS were not copied (only their small pointer files); large-file support is coming.")
    if _blob_at(work, branch, ".gitmodules"):
        warnings.append("Submodules are shown as links; their contents were not copied.")
    return branch, warnings


def _finish(db: Session, job_id: uuid.UUID, work: Path, branch: str, warnings: list[str]) -> None:
    job = db.scalar(select(RepoImport).where(RepoImport.id == job_id).with_for_update())
    if job is None or job.status is not ImportStatus.running:
        raise _Canceled()
    user = db.get(User, job.user_id)
    if user is None or not user.is_active or not user.username:
        raise ImportFailed("your account can't own repositories right now")
    s = get_settings()
    if repos_svc.find(db, user.username, job.target_name):
        raise ImportFailed(f"a repository named {job.target_name} was created while this import ran; import again with another name")
    if (db.scalar(select(func.count()).where(Repository.owner_id == user.id)) or 0) >= s.repo_max_per_user:
        raise ImportFailed(f"you've reached the limit of {s.repo_max_per_user} repositories")
    repo = Repository(
        owner_id=user.id, name=job.target_name, kind=job.kind, description=job.description, visibility=job.visibility,
        default_branch=branch, source_url=job.source_url, imported_at=now(),
    )
    db.add(repo)
    db.flush()
    db.refresh(repo)
    dest = git.repo_dir(repo.id)
    os.rename(work, dest)  # same filesystem: atomic
    try:
        repos_svc.refresh_after_push(repo)
        job.status, job.phase, job.repo_id, job.finished_at = ImportStatus.done, "", repo.id, now()
        job.bytes_received, job.warnings, job.token_enc = repo.size_bytes, warnings, None
        audit(db, actor=user, action="repo.import", entity_type="repo", entity_id=str(repo.id),
              entity_label=f"{user.username}/{repo.name}", changes={"source": job.source_url, "visibility": repo.visibility.value})
        db.commit()
    except Exception:
        db.rollback()
        shutil.rmtree(dest, ignore_errors=True)
        raise


def _fail(job_id: uuid.UUID, message: str) -> None:
    with SessionLocal() as db:
        db.execute(
            update(RepoImport).where(RepoImport.id == job_id, RepoImport.status == ImportStatus.running)
            .values(status=ImportStatus.failed, error=scrub(message)[:2000], phase="", finished_at=now(), token_enc=None)
        )
        db.commit()


def run_job(job_id: uuid.UUID) -> None:
    with SessionLocal() as db:
        job = db.get(RepoImport, job_id)
        if job is None or job.status is not ImportStatus.running:
            return
        clone_url, web_url, token_enc, auth_kind = job.clone_url, job.source_url, job.token_enc, job.auth
    work = work_dir(job_id)
    auth: Auth | None = None
    try:
        src = parse_source(web_url)
        if src.clone_url != clone_url:
            raise ImportFailed("the source address is no longer allowed")
        if token_enc:
            try:
                auth = Auth(secretbox.decrypt(token_enc, f"job:{job_id}"), auth_kind or "token")
            except (ValueError, secretbox.SecretsOff):
                raise ImportFailed("the access token for this import can't be read any more; start the import again") from None
        pin = resolve_public(src)
        meta = provider_meta(src, auth)
        check_size(meta.get("size_bytes"))
        remote = ls_remote(src, pin, auth)
        if _beat(job_id, 0, "fetching") is not ImportStatus.running:
            raise _Canceled()
        _rm_work(work)
        git.init(work, git.check_branch(remote.head) if remote.head else "main")
        _fetch(job_id, src, pin, work, auth)
        branch, warnings = _check(job_id, work, remote, meta)
        if _beat(job_id, git.size_bytes(work), "finishing") is not ImportStatus.running:
            raise _Canceled()
        with SessionLocal() as db:
            _finish(db, job_id, work, branch, warnings)
    except _Canceled:
        _rm_work(work)
    except (ImportFailed, Invalid) as e:
        _rm_work(work)
        msg = scrub(e.message, (auth.token,) if auth else ())
        _fail(job_id, msg[:1].upper() + msg[1:])
    except Exception:
        log.exception("import %s failed", job_id)
        _rm_work(work)
        _fail(job_id, "Something went wrong on our side while importing. Please try again.")


def recover() -> int:
    """Fail jobs whose worker died (no heartbeat), and remove work folders no running job owns."""
    with SessionLocal() as db:
        stale = list(db.scalars(
            select(RepoImport).where(RepoImport.status == ImportStatus.running, RepoImport.heartbeat_at < now() - STALE_AFTER)
            .with_for_update(skip_locked=True)
        ))
        for job in stale:
            job.status, job.phase, job.finished_at, job.token_enc = ImportStatus.failed, "", now(), None
            job.error = "The import was interrupted (the server restarted). Please try again."
        db.flush()  # the session doesn't autoflush: make the query below see those jobs as failed
        running = {str(i) for i in db.scalars(select(RepoImport.id).where(RepoImport.status == ImportStatus.running))}
        db.commit()
    for d in imports_dir().iterdir():
        if d.name.removesuffix(".git") not in running:
            # Leave very fresh folders alone: their job may have been claimed a moment ago
            try:
                if time.time() - d.stat().st_mtime > 60:
                    shutil.rmtree(d, ignore_errors=True)
            except OSError:
                pass
    return len(stale)


_wake = threading.Event()
_stop = threading.Event()
_threads: list[threading.Thread] = []


def wake() -> None:
    _wake.set()


def _loop(recovering: bool) -> None:
    last_recover = 0.0
    while not _stop.is_set():
        try:
            if recovering and time.monotonic() - last_recover > 60:
                last_recover = time.monotonic()
                recover()
            if run_next() is not None:
                continue
        except Exception:
            log.exception("import worker error")
        _wake.wait(5)
        _wake.clear()


def start_worker() -> None:
    if _threads:
        return
    _stop.clear()
    v = ".".join(map(str, git_version()))
    log.info("import worker: %d thread(s), git %s", get_settings().import_concurrency, v)
    if git_version() < (2, 39):
        log.warning("git %s is old; update it (security fixes). Imports from self-hosted servers need 2.37+", v)
    for i in range(max(1, get_settings().import_concurrency)):
        t = threading.Thread(target=_loop, args=(i == 0,), name=f"import-worker-{i}", daemon=True)
        t.start()
        _threads.append(t)


def stop_worker() -> None:
    _stop.set()
    _wake.set()
    _threads.clear()
