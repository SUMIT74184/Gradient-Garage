"""Connected GitHub / GitLab accounts (read-only), used to list a member's repositories and import private ones.

- GitHub: a GitHub App (not an OAuth App). Its user tokens can only read the repositories the member chose
  when installing the app, with the app's read-only Contents + Metadata permissions. Tokens last 8 hours and
  are refreshed with a refresh token (6 months).
- GitLab (gitlab.com or a self-hosted server from GITLAB_SELF_HOSTED): OAuth with `read_api read_repository`.
- The OAuth `state` is HMAC-signed and names the member, provider and server; the PKCE verifier is derived
  from it on this server. The code is exchanged here, so the token never reaches the browser or the website.
- Tokens are AES-GCM encrypted, bound to (member, server). Disconnecting revokes the grant at the provider.
"""

import logging
import time
import uuid
from dataclasses import dataclass
from datetime import timedelta
from urllib.parse import quote, urlencode

import httpx
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal
from app.errors import AppError, Invalid, NotFound
from app.models import ProviderConnection, User
from app.services import importer, secretbox
from app.services.auth import now
from app.services.history import audit

log = logging.getLogger("gradient_garage.connections")

TIMEOUT = 10.0
MAX_BYTES = 4 * 1024 * 1024
REFRESH_MARGIN = timedelta(minutes=5)
PAGE_SIZE = 30
GITHUB_MAX_REPOS = 1000
GITLAB_SCOPES = "read_api read_repository"
_CACHE_SECONDS = 60


class Reconnect(AppError):
    """The provider no longer accepts the token: the member has to connect again."""

    status_code = 409

    def __init__(self, label: str) -> None:
        super().__init__(f"your {label} connection has expired or was revoked; connect again", code="reconnect")


@dataclass(frozen=True)
class App:
    provider: str  # github | gitlab
    host: str
    client_id: str
    client_secret: str

    @property
    def label(self) -> str:
        return "GitHub" if self.provider == "github" else ("GitLab" if self.host == "gitlab.com" else f"GitLab ({self.host})")

    @property
    def base(self) -> str:
        return f"https://{self.host}"

    @property
    def api(self) -> str:
        return "https://api.github.com" if self.provider == "github" else f"{self.base}/api/v4"


def apps() -> list[App]:
    s = get_settings()
    out: list[App] = []
    if s.github_app_client_id and s.github_app_client_secret:
        out.append(App("github", "github.com", s.github_app_client_id, s.github_app_client_secret))
    if s.gitlab_client_id and s.gitlab_client_secret:
        out.append(App("gitlab", "gitlab.com", s.gitlab_client_id, s.gitlab_client_secret))
    for host, (cid, secret) in sorted(importer.gitlab_self_hosted().items()):
        out.append(App("gitlab", host, cid, secret))
    return out


def get_app(provider: str, host: str | None) -> App:
    host = (host or ("github.com" if provider == "github" else "gitlab.com")).strip().lower()
    for a in apps():
        if a.provider == provider and a.host == host:
            return a
    raise NotFound(f"connecting {provider} accounts isn't set up on this server")


def redirect_uri(provider: str) -> str:
    return f"{get_settings().app_url.rstrip('/')}/connect/{provider}/callback"


def manage_url(app: App) -> str | None:
    """Where the member chooses which repositories the GitHub App may read."""
    slug = get_settings().github_app_slug
    return f"https://github.com/apps/{slug}/installations/new" if app.provider == "github" and slug else None


# ---------- HTTP to the provider (fixed, configured hosts only) ----------


def _check_host(app: App) -> None:
    # Self-hosted servers: refuse when the name points into a private network (same rule as imports)
    if app.host not in ("github.com", "gitlab.com"):
        importer.resolve_public(importer.Source(provider="gitlab", host=app.host, port=None, path="x/y",
                                                clone_url=f"https://{app.host}/x/y.git", web_url=f"https://{app.host}/x/y",
                                                name="y", kind=importer.RepoKind.code))


def _request(method: str, url: str, *, headers: dict | None = None, data: dict | None = None, json: dict | None = None,
             params: dict | None = None, auth: tuple[str, str] | None = None) -> tuple[int, object, httpx.Headers | None]:
    """(status, parsed JSON or None, headers). Status 0 means the provider couldn't be reached."""
    try:
        with httpx.Client(timeout=TIMEOUT, follow_redirects=False, trust_env=False) as c:
            r = c.request(method, url, headers={"Accept": "application/json", "User-Agent": "gradient-garage", **(headers or {})},
                          data=data, json=json, params=params, auth=auth)
    except httpx.HTTPError:
        return 0, None, None
    if len(r.content) > MAX_BYTES:
        return r.status_code, None, r.headers
    try:
        return r.status_code, r.json() if r.content else None, r.headers
    except ValueError:
        return r.status_code, None, r.headers


def _unreachable(app: App) -> AppError:
    e = AppError(f"couldn't reach {app.label}; try again in a moment")
    e.status_code = 502
    return e


# ---------- connect ----------


def _check_member(user: User) -> None:
    importer.check_member(user)
    if not secretbox.enabled():
        raise secretbox.SecretsOff("connecting accounts is switched off on this server (no IMPORT_SECRET_KEY)")


def start(user: User, provider: str, host: str | None, authorize_only: bool = False) -> str:
    """Where to send the member.

    GitHub (like Vercel): the app's install page, where the member picks repositories and, with "Request user
    authorization (OAuth) during installation" on, authorizes in the same step; GitHub then sends them to the
    callback with a code. The install page takes no PKCE challenge, so the state records it ("i") and finish()
    doesn't send a verifier; the client secret and the signed, member-bound state still protect the exchange.
    `authorize_only` is the plain OAuth authorize page (with PKCE): used when the app is already installed and
    GitHub came back without a code."""
    _check_member(user)
    app = get_app(provider, host)
    slug = get_settings().github_app_slug
    if app.provider == "github" and slug and not authorize_only:
        state = secretbox.sign_state({"u": str(user.id), "p": app.provider, "h": app.host, "i": 1})
        return f"https://github.com/apps/{quote(slug, safe='')}/installations/new?{urlencode({'state': state})}"
    state = secretbox.sign_state({"u": str(user.id), "p": app.provider, "h": app.host})
    challenge = secretbox.pkce_challenge(secretbox.pkce_verifier(state))
    params = {"client_id": app.client_id, "redirect_uri": redirect_uri(app.provider), "state": state,
              "code_challenge": challenge, "code_challenge_method": "S256"}
    if app.provider == "github":
        return f"https://github.com/login/oauth/authorize?{urlencode(params)}"
    return f"{app.base}/oauth/authorize?{urlencode({**params, 'response_type': 'code', 'scope': GITLAB_SCOPES})}"


@dataclass
class Tokens:
    access: str
    refresh: str | None
    expires_in: int | None
    refresh_expires_in: int | None
    scope: str

    def __repr__(self) -> str:
        return "Tokens(***)"


def _token_call(app: App, form: dict) -> Tokens | None:
    """POST the token endpoint; None when the provider refused the grant."""
    _check_host(app)
    url = "https://github.com/login/oauth/access_token" if app.provider == "github" else f"{app.base}/oauth/token"
    status, data, _ = _request("POST", url, data={"client_id": app.client_id, "client_secret": app.client_secret, **form})
    if status == 0:
        raise _unreachable(app)
    # GitHub answers errors with 200 + {"error": …}
    if status != 200 or not isinstance(data, dict) or not isinstance(data.get("access_token"), str) or "error" in data:
        return None

    def num(k: str) -> int | None:
        v = data.get(k)
        return int(v) if isinstance(v, (int, float)) or (isinstance(v, str) and v.isdigit()) else None

    refresh = data.get("refresh_token")
    return Tokens(data["access_token"], refresh if isinstance(refresh, str) and refresh else None, num("expires_in"),
                  num("refresh_token_expires_in"), str(data.get("scope") or "")[:500])


def _whoami(app: App, token: str) -> tuple[str, str]:
    status, data, _ = _request("GET", f"{app.api}/user", headers={"Authorization": f"Bearer {token}"})
    if status == 0:
        raise _unreachable(app)
    if status != 200 or not isinstance(data, dict) or "id" not in data:
        raise Invalid(f"{app.label} didn't tell us which account was connected; try again")
    login = data.get("login") if app.provider == "github" else data.get("username")
    return str(data["id"])[:64], str(login or data["id"])[:255]


def _bound(user_id: uuid.UUID, host: str) -> str:
    return f"conn:{user_id}:{host}"


def _store(conn: ProviderConnection, t: Tokens) -> None:
    bound = _bound(conn.user_id, conn.host)
    conn.access_token_enc = secretbox.encrypt(t.access, bound)
    conn.refresh_token_enc = secretbox.encrypt(t.refresh, bound + ":refresh") if t.refresh else None
    conn.expires_at = now() + timedelta(seconds=t.expires_in) if t.expires_in else None
    conn.refresh_expires_at = now() + timedelta(seconds=t.refresh_expires_in) if t.refresh_expires_in else None
    if t.scope:
        conn.scopes = t.scope


def finish(db: Session, user: User, provider: str, code: str, state: str) -> ProviderConnection:
    """The provider sent the member back with `code`: check the state, exchange the code, store the connection."""
    _check_member(user)
    data = secretbox.read_state(state)
    if not data or data.get("u") != str(user.id) or data.get("p") != provider or not isinstance(data.get("h"), str):
        raise Invalid("this connection link has expired or belongs to another sign-in; start again", code="state")
    app = get_app(provider, data["h"])
    code = (code or "").strip()
    if not code or len(code) > 500:
        raise Invalid("the provider didn't send a code; start again", code="state")
    form = {"grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri(app.provider)}
    if not data.get("i"):
        form["code_verifier"] = secretbox.pkce_verifier(state)
    t = _token_call(app, form)
    if t is None:
        raise Invalid(f"{app.label} didn't accept the connection; start again", code="exchange")
    ext_id, login = _whoami(app, t.access)
    conn = db.scalar(select(ProviderConnection).where(ProviderConnection.user_id == user.id, ProviderConnection.host == app.host)
                     .with_for_update())
    if conn is None:
        conn = ProviderConnection(user_id=user.id, provider=app.provider, host=app.host, provider_user_id=ext_id, login=login,
                                  scopes="", access_token_enc=b"")
        db.add(conn)
    conn.provider_user_id, conn.login, conn.last_used_at = ext_id, login, now()
    conn.scopes = "contents:read metadata:read" if app.provider == "github" else GITLAB_SCOPES
    _store(conn, t)
    db.flush()
    _cache.pop((user.id, app.host), None)
    audit(db, actor=user, action="connection.create", entity_type="user", entity_id=str(user.id), entity_label=user.email,
          changes={"provider": app.label, "account": login})
    return conn


def access_token(db: Session, conn: ProviderConnection) -> str:
    """A usable access token, refreshed when it's about to expire.

    Refresh tokens are single-use, so the refresh runs in its own transaction under a row lock and is committed
    at once: a later failure in the caller's request can't lose the new token."""
    app = get_app(conn.provider, conn.host)
    if conn.expires_at is None or conn.expires_at - REFRESH_MARGIN > now():
        return secretbox.decrypt(conn.access_token_enc, _bound(conn.user_id, conn.host))
    with SessionLocal() as own:
        row = own.scalar(select(ProviderConnection).where(ProviderConnection.id == conn.id).with_for_update())
        if row is None:
            raise Reconnect(app.label)
        bound = _bound(row.user_id, row.host)
        if row.expires_at is None or row.expires_at - REFRESH_MARGIN > now():  # another request refreshed it
            own.commit()
            db.refresh(conn)
            return secretbox.decrypt(row.access_token_enc, bound)
        if not row.refresh_token_enc or (row.refresh_expires_at and row.refresh_expires_at <= now()):
            raise Reconnect(app.label)
        form = {"grant_type": "refresh_token", "refresh_token": secretbox.decrypt(row.refresh_token_enc, bound + ":refresh")}
        if app.provider == "gitlab":
            form["redirect_uri"] = redirect_uri(app.provider)
        t = _token_call(app, form)
        if t is None:
            raise Reconnect(app.label)
        _store(row, t)
        row.last_used_at = now()
        own.commit()
    db.refresh(conn)
    return t.access


def _revoke(app: App, token: str) -> None:
    """Best effort: the row is deleted whatever the provider says."""
    try:
        _check_host(app)
        if app.provider == "github":
            # Removes the member's authorization of the app (all of its tokens)
            _request("DELETE", f"https://api.github.com/applications/{app.client_id}/grant",
                     headers={"Accept": "application/vnd.github+json"}, json={"access_token": token},
                     auth=(app.client_id, app.client_secret))
        else:
            _request("POST", f"{app.base}/oauth/revoke",
                     data={"client_id": app.client_id, "client_secret": app.client_secret, "token": token})
    except Exception:  # noqa: BLE001 - never block a disconnect
        log.warning("couldn't revoke %s token at the provider", app.host)


def disconnect(db: Session, user: User, provider: str, host: str | None) -> None:
    host = (host or ("github.com" if provider == "github" else "gitlab.com")).strip().lower()
    conn = db.scalar(select(ProviderConnection).where(ProviderConnection.user_id == user.id, ProviderConnection.host == host,
                                                      ProviderConnection.provider == provider))
    if conn is None:
        raise NotFound("not connected")
    label = host
    try:
        app = get_app(provider, host)
        label = app.label
        token = secretbox.decrypt(conn.access_token_enc, _bound(conn.user_id, conn.host))
        _revoke(app, token)
    except (AppError, ValueError):
        pass
    db.execute(delete(ProviderConnection).where(ProviderConnection.id == conn.id))
    _cache.pop((user.id, host), None)
    audit(db, actor=user, action="connection.delete", entity_type="user", entity_id=str(user.id), entity_label=user.email,
          changes={"provider": label, "account": conn.login})


def connection_out(conn: ProviderConnection | None) -> dict | None:
    if conn is None:
        return None
    return {"login": conn.login, "connectedAt": conn.created_at.isoformat() if conn.created_at else None,
            "lastUsedAt": conn.last_used_at.isoformat() if conn.last_used_at else None, "scopes": conn.scopes}


def overview(db: Session, user: User) -> dict:
    """Every provider the site knows about. GitHub and GitLab are always listed so members can see the option;
    `configured` is false until the owner registers the app (then the Connect button is disabled)."""
    mine = {c.host: c for c in db.scalars(select(ProviderConnection).where(ProviderConnection.user_id == user.id))}
    ready = secretbox.enabled()
    listed = apps()
    hosts = {a.host for a in listed}
    for provider, host in (("github", "github.com"), ("gitlab", "gitlab.com")):
        if host not in hosts:
            listed.append(App(provider, host, "", ""))
    listed.sort(key=lambda a: (a.host not in ("github.com", "gitlab.com"), a.host != "github.com", a.host))
    return {
        "enabled": ready,
        "privateTokens": ready,
        "providers": [
            {
                "provider": a.provider,
                "host": a.host,
                "label": a.label,
                "configured": bool(a.client_id) and ready,
                "callbackUrl": redirect_uri(a.provider),
                "manageUrl": manage_url(a) if a.client_id else None,
                "connection": connection_out(mine.get(a.host)) if a.client_id else None,
            }
            for a in listed
        ],
    }


# ---------- the member's repositories at the provider ----------

_cache: dict[tuple[uuid.UUID, str], tuple[float, list[dict]]] = {}


def _str(v: object, n: int) -> str:
    return " ".join(v.split())[:n] if isinstance(v, str) else ""


def _github_repos(app: App, token: str) -> list[dict]:
    h = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
    status, data, _ = _request("GET", f"{app.api}/user/installations", headers=h, params={"per_page": 100})
    if status == 0:
        raise _unreachable(app)
    if status == 401:
        raise Reconnect(app.label)
    if status != 200 or not isinstance(data, dict):
        raise AppError(f"{app.label} didn't return your repositories; try again")
    out: dict[str, dict] = {}
    for inst in (data.get("installations") or [])[:20]:
        if not isinstance(inst, dict) or not isinstance(inst.get("id"), int):
            continue
        for page in range(1, 11):
            status, d, _ = _request("GET", f"{app.api}/user/installations/{inst['id']}/repositories", headers=h,
                                    params={"per_page": 100, "page": page})
            repos = d.get("repositories") if status == 200 and isinstance(d, dict) else None
            if not isinstance(repos, list):
                break
            for r in repos:
                if isinstance(r, dict) and isinstance(r.get("full_name"), str):
                    out[r["full_name"]] = {
                        "fullName": _str(r["full_name"], 300),
                        "url": f"https://github.com/{r['full_name']}",
                        "private": bool(r.get("private")),
                        "description": _str(r.get("description"), 300),
                        "sizeBytes": int(r["size"]) * 1024 if isinstance(r.get("size"), int) else None,
                        "updatedAt": _str(r.get("pushed_at") or r.get("updated_at"), 40) or None,
                    }
            if len(repos) < 100 or len(out) >= GITHUB_MAX_REPOS:
                break
    return sorted(out.values(), key=lambda r: r["updatedAt"] or "", reverse=True)


def _gitlab_repos(app: App, token: str, q: str, page: int) -> tuple[list[dict], bool]:
    params = {"membership": "true", "min_access_level": 20, "order_by": "last_activity_at", "per_page": PAGE_SIZE,
              "page": page, "statistics": "true", "archived": "false"}
    if q:
        params["search"] = q
    status, data, headers = _request("GET", f"{app.api}/projects", headers={"Authorization": f"Bearer {token}"}, params=params)
    if status == 0:
        raise _unreachable(app)
    if status == 401:
        raise Reconnect(app.label)
    if status != 200 or not isinstance(data, list):
        raise AppError(f"{app.label} didn't return your repositories; try again")
    out = []
    for r in data:
        if not isinstance(r, dict) or not isinstance(r.get("path_with_namespace"), str):
            continue
        stats = r.get("statistics") if isinstance(r.get("statistics"), dict) else {}
        out.append({
            "fullName": _str(r["path_with_namespace"], 300),
            "url": f"{app.base}/{r['path_with_namespace']}",
            "private": r.get("visibility") != "public",
            "description": _str(r.get("description"), 300),
            "sizeBytes": stats.get("repository_size") if isinstance(stats.get("repository_size"), int) else None,
            "updatedAt": _str(r.get("last_activity_at"), 40) or None,
        })
    return out, bool(headers and headers.get("x-next-page"))


def list_repos(db: Session, user: User, provider: str, host: str | None, q: str, page: int) -> dict:
    importer.check_member(user)
    app = get_app(provider, host)
    conn = db.scalar(select(ProviderConnection).where(ProviderConnection.user_id == user.id, ProviderConnection.host == app.host))
    if conn is None:
        raise NotFound(f"connect your {app.label} account first")
    q = " ".join((q or "").split())[:100]
    page = max(1, min(page, 100))
    token = access_token(db, conn)
    conn.last_used_at = now()
    if app.provider == "gitlab":
        items, more = _gitlab_repos(app, token, q, page)
    else:
        key = (user.id, app.host)
        hit = _cache.get(key)
        if hit and time.monotonic() - hit[0] < _CACHE_SECONDS:
            every = hit[1]
        else:
            every = _github_repos(app, token)
            _cache[key] = (time.monotonic(), every)
        if q:
            every = [r for r in every if q.lower() in r["fullName"].lower()]
        items = every[(page - 1) * PAGE_SIZE : page * PAGE_SIZE]
        more = len(every) > page * PAGE_SIZE
    return {"items": items, "hasMore": more, "page": page, "account": conn.login, "manageUrl": manage_url(app)}
