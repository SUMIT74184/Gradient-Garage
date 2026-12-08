"""Private imports with a token (Phase B) and connected GitHub / GitLab accounts (Phase C), docs/import-plan.md.

Git traffic goes to the local test git server; the providers' HTTP APIs are faked at connections._request."""

import base64
import hashlib
import subprocess
import uuid
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

import pytest
from sqlalchemy import select, update

from app.config import get_settings
from app.db import SessionLocal
from app.models import AccessToken, AuditLog, ImportStatus, ProviderConnection, RepoImport, Repository, TokenScope, User
from app.services import connections, git, importer, secretbox
from app.services import repos as repos_svc
from app.services.auth import now
from tests.test_imports import push_source, verified
from tests.test_repos import API, member, server  # noqa: F401  (server is a fixture)


def alice_read_token() -> str:
    with SessionLocal() as db:
        alice = db.scalar(select(User).where(User.username == "alice"))
        token, _ = repos_svc.create_token(db, alice, name="read", scope=TokenScope.read, days=None)
        db.commit()
    return token


@pytest.fixture
def src(server):
    url = push_source(server, name="secret")
    with SessionLocal() as db:
        db.execute(update(Repository).where(Repository.name == "secret").values(visibility="private"))
        db.commit()
    return url, alice_read_token()


def job_row(job_id: str) -> RepoImport:
    with SessionLocal() as db:
        return db.get(RepoImport, uuid.UUID(job_id))


# ---------- secretbox ----------


def test_secretbox_roundtrip_binding_and_state(monkeypatch):
    blob = secretbox.encrypt("ghp_secret", "job:1")
    assert b"ghp_secret" not in blob
    assert secretbox.decrypt(blob, "job:1") == "ghp_secret"
    with pytest.raises(ValueError):
        secretbox.decrypt(blob, "job:2")  # bound to its row
    with pytest.raises(ValueError):
        secretbox.decrypt(blob[:-1] + bytes([blob[-1] ^ 1]), "job:1")

    st = secretbox.sign_state({"u": "x"})
    assert secretbox.read_state(st)["u"] == "x"
    body, sig = st.split(".")
    assert secretbox.read_state(body + "." + sig[:-2] + "AA") is None
    forged = base64.urlsafe_b64encode(b'{"u":"y","exp":9999999999,"n":"a"}').decode().rstrip("=")
    assert secretbox.read_state(f"{forged}.{sig}") is None
    assert secretbox.read_state(secretbox.sign_state({"u": "x"}, ttl=-1)) is None
    v = secretbox.pkce_verifier(st)
    assert v == secretbox.pkce_verifier(st) and v != secretbox.pkce_verifier(secretbox.sign_state({"u": "x"}))

    monkeypatch.setattr(get_settings(), "import_secret_key", "")
    assert not secretbox.enabled()
    with pytest.raises(secretbox.SecretsOff):
        secretbox.encrypt("x", "y")
    monkeypatch.setattr(get_settings(), "import_secret_key", "c2hvcnQ=")
    with pytest.raises(RuntimeError):
        secretbox.check_key()


def test_scrub_removes_token_forms():
    tok = "glpat-abcdefghijkl"
    text = "\n".join([
        f"fatal: {tok}", base64.b64encode(f"oauth2:{tok}".encode()).decode(), base64.b64encode(f"x-access-token:{tok}".encode()).decode(),
        "Authorization: Basic Zm9vOmJhcg==", f"https://user:{tok}@gitlab.com/x",
    ])
    out = importer.scrub(text, (tok,))
    assert tok not in out and "Zm9vOmJhcg" not in out
    assert base64.b64encode(f"oauth2:{tok}".encode()).decode() not in out


# ---------- Phase B: pasted token ----------


def test_private_import_needs_token(src):
    url, token = src
    b = verified("bob@example.com", "bob")
    r = b.post(f"{API}/imports/preview", json={"url": url})
    assert r.status_code == 422 and "read-only access token" in r.json()["detail"]
    r = b.post(f"{API}/imports/preview", json={"url": url, "token": "gg_wrongwrongwrong"})
    assert r.status_code == 422 and "token doesn't give read access" in r.json()["detail"]
    assert "gg_wrong" not in r.text
    assert b.post(f"{API}/imports/preview", json={"url": url, "token": "has space in it"}).status_code == 422
    r = b.post(f"{API}/imports/preview", json={"url": url, "token": token})
    assert r.status_code == 200, r.text
    assert r.json()["auth"] == "token" and r.json()["branches"] == 2


def test_private_import_with_token_end_to_end(src, monkeypatch):
    url, token = src
    b = verified("bob@example.com", "bob")
    seen: list = []
    real_popen, real_run = subprocess.Popen, subprocess.run

    def spy_popen(cmd, *a, **k):
        seen.append((list(cmd), dict(k.get("env") or {})))
        return real_popen(cmd, *a, **k)

    def spy_run(cmd, *a, **k):
        seen.append((list(cmd), dict(k.get("env") or {})))
        return real_run(cmd, *a, **k)

    monkeypatch.setattr(subprocess, "Popen", spy_popen)
    monkeypatch.setattr(subprocess, "run", spy_run)

    r = b.post(f"{API}/imports", json={"url": url, "name": "copy", "visibility": "private", "token": token})
    assert r.status_code == 201, r.text
    job = r.json()
    assert job["auth"] == "token" and token not in r.text
    row = job_row(job["id"])
    assert row.token_enc and token.encode() not in row.token_enc
    assert secretbox.decrypt(row.token_enc, f"job:{row.id}") == token

    assert importer.run_next() == uuid.UUID(job["id"])
    row = job_row(job["id"])
    assert row.status is ImportStatus.done, row.error
    assert row.token_enc is None  # gone as soon as the job ends

    # The token never appears on a command line, only as a header in git's environment, scoped to the server
    git_calls = [(c, e) for c, e in seen if c and c[0] == "git"]
    assert git_calls
    assert all(token not in " ".join(c) for c, _ in git_calls)
    authed = [e for c, e in git_calls if "GIT_CONFIG_VALUE_0" in e]
    assert authed and all(e["GIT_CONFIG_KEY_0"].startswith("http.http://127.0.0.1:") for e in authed)
    assert base64.b64decode(authed[0]["GIT_CONFIG_VALUE_0"].removeprefix("Authorization: Basic ")).decode() == f"oauth2:{token}"

    with SessionLocal() as db:
        repo = db.get(Repository, row.repo_id)
        dest = git.repo_dir(repo.id)
        config = (dest / "config").read_text()
        assert token not in config and "127.0.0.1" not in config
        audits = db.scalars(select(AuditLog).where(AuditLog.action == "repo.import")).all()
        assert audits and all(token not in str(a.changes) for a in audits)
    assert b.get(f"{API}/repos/bob/copy").json()["visibility"] == "private"


def test_failed_and_canceled_jobs_drop_the_token(src):
    url, token = src
    b = verified("bob@example.com", "bob")
    job = b.post(f"{API}/imports", json={"url": url, "name": "c1", "visibility": "private", "token": token}).json()
    assert b.post(f"{API}/imports/{job['id']}/cancel").status_code == 200
    assert job_row(job["id"]).token_enc is None

    # Alice revokes the token after the job was queued: the job fails, with no token in the message
    job = b.post(f"{API}/imports", json={"url": url, "name": "c2", "visibility": "private", "token": token}).json()
    with SessionLocal() as db:
        db.execute(AccessToken.__table__.delete())
        db.commit()
    importer.run_next()
    row = job_row(job["id"])
    assert row.status is ImportStatus.failed and row.token_enc is None
    assert token not in row.error and "token doesn't give read access" in row.error


def test_tokens_need_the_key(src, monkeypatch):
    url, token = src
    b = verified("bob@example.com", "bob")
    monkeypatch.setattr(get_settings(), "import_secret_key", "")
    r = b.post(f"{API}/imports/preview", json={"url": url, "token": token})
    assert r.status_code == 503 and "switched off" in r.json()["detail"]
    assert b.post(f"{API}/imports", json={"url": url, "name": "c", "visibility": "private", "token": token}).status_code == 503


# ---------- Phase C: connected accounts ----------


class FakeProvider:
    """Answers connections._request like GitHub / GitLab would, and records every call."""

    def __init__(self):
        self.calls: list[dict] = []
        self.tokens = iter(["ghu_first", "ghu_second", "ghu_third"])
        self.refresh_ok = True
        self.verifiers: list[str] = []

    def __call__(self, method, url, *, headers=None, data=None, json=None, params=None, auth=None):
        self.calls.append({"method": method, "url": url, "headers": headers or {}, "data": data, "json": json, "params": params, "auth": auth})
        path = urlsplit(url).path
        if path in ("/login/oauth/access_token", "/oauth/token"):
            if data.get("grant_type") == "refresh_token" and not self.refresh_ok:
                return 200 if "github" in url else 400, {"error": "bad_refresh_token"}, {}
            if data.get("code_verifier"):
                self.verifiers.append(data["code_verifier"])
            return 200, {"access_token": next(self.tokens), "refresh_token": "ghr_refresh", "expires_in": 28800,
                         "refresh_token_expires_in": 15897600, "token_type": "bearer", "scope": ""}, {}
        if path in ("/user", "/api/v4/user"):
            return 200, {"id": 4242, "login": "octo", "username": "octo-gl"}, {}
        if path == "/user/installations":
            return 200, {"installations": [{"id": 1}, {"id": 2}]}, {}
        if path == "/user/installations/1/repositories":
            return 200, {"repositories": [
                {"full_name": "octo/private-model", "private": True, "description": "secret <b>weights</b>", "size": 10,
                 "pushed_at": "2026-12-01T00:00:00Z"},
                {"full_name": "octo/old", "private": False, "description": None, "size": 1, "pushed_at": "2025-01-01T00:00:00Z"},
            ]}, {}
        if path == "/user/installations/2/repositories":
            return 200, {"repositories": [{"full_name": "acme/tool", "private": True, "pushed_at": "2026-06-01T00:00:00Z"}]}, {}
        if path == "/api/v4/projects":
            return 200, [{"path_with_namespace": "grp/sub/proj", "visibility": "private", "description": "x",
                          "last_activity_at": "2026-11-01T00:00:00Z", "statistics": {"repository_size": 2048}}], {"x-next-page": ""}
        if "/grant" in path or path == "/oauth/revoke":
            return 204, None, {}
        return 404, None, {}


@pytest.fixture
def github(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "github_app_client_id", "Iv1.test")
    monkeypatch.setattr(s, "github_app_client_secret", "gh-client-secret")
    monkeypatch.setattr(s, "github_app_slug", "gg-test")
    monkeypatch.setattr(s, "gitlab_client_id", "gl-id")
    monkeypatch.setattr(s, "gitlab_client_secret", "gl-secret")
    fake = FakeProvider()
    monkeypatch.setattr(connections, "_request", fake)
    connections._cache.clear()
    return fake


def connect(c, fake: FakeProvider, provider: str = "github") -> dict:
    r = c.post(f"{API}/connections/{provider}/start", json={})
    assert r.status_code == 200, r.text
    q = parse_qs(urlsplit(r.json()["url"]).query)
    r = c.post(f"{API}/connections/{provider}/finish", json={"code": "the-code", "state": q["state"][0]})
    assert r.status_code == 200, r.text
    return q


def test_connect_github(github):
    b = verified("bob@example.com", "bob")
    assert b.get(f"{API}/connections").json()["providers"][0] == {
        "provider": "github", "host": "github.com", "label": "GitHub", "manageUrl": "https://github.com/apps/gg-test/installations/new",
        "configured": True, "callbackUrl": "http://localhost:3000/connect/github/callback", "connection": None,
    }
    # Default: one step like Vercel, the app's install page (pick repositories + authorize), no PKCE there
    r = b.post(f"{API}/connections/github/start", json={})
    url = urlsplit(r.json()["url"])
    q = parse_qs(url.query)
    assert url.netloc == "github.com" and url.path == "/apps/gg-test/installations/new" and list(q) == ["state"]
    r = b.post(f"{API}/connections/github/finish", json={"code": "install-code", "state": q["state"][0]})
    assert r.status_code == 200, r.text
    assert r.json()["connection"]["login"] == "octo" and github.verifiers == []
    token_call = [c for c in github.calls if c["url"].endswith("/login/oauth/access_token")][-1]
    assert token_call["data"]["client_secret"] == "gh-client-secret" and "code_verifier" not in token_call["data"]

    # Already installed: plain authorize with PKCE
    r = b.post(f"{API}/connections/github/start", json={"authorize": True})
    url = urlsplit(r.json()["url"])
    q = parse_qs(url.query)
    assert url.netloc == "github.com" and url.path == "/login/oauth/authorize"
    assert q["client_id"] == ["Iv1.test"] and q["code_challenge_method"] == ["S256"]
    assert q["redirect_uri"] == [f"{get_settings().app_url}/connect/github/callback"]
    assert "scope" not in q  # a GitHub App's permissions come from the app, not from scopes

    r = b.post(f"{API}/connections/github/finish", json={"code": "the-code", "state": q["state"][0]})
    assert r.status_code == 200, r.text
    assert r.json()["connection"]["login"] == "octo"
    assert "ghu_" not in r.text and "ghr_" not in r.text
    # PKCE: the verifier sent to GitHub matches the challenge in the authorize URL
    v = github.verifiers[0]
    assert base64.urlsafe_b64encode(hashlib.sha256(v.encode()).digest()).decode().rstrip("=") == q["code_challenge"][0]

    with SessionLocal() as db:
        conn = db.scalar(select(ProviderConnection))
        assert b"ghu_second" not in conn.access_token_enc and b"ghr_refresh" not in (conn.refresh_token_enc or b"")
        assert secretbox.decrypt(conn.access_token_enc, f"conn:{conn.user_id}:github.com") == "ghu_second"  # reconnect replaced it
        a = db.scalar(select(AuditLog).where(AuditLog.action == "connection.create"))
        assert a and "ghu_" not in str(a.changes)
    listed = b.get(f"{API}/connections").json()
    assert listed["enabled"] and listed["providers"][0]["connection"]["login"] == "octo"


def test_connect_refuses_bad_state_and_unverified(github):
    a = verified("anna@example.com", "anna")
    b = verified("bob@example.com", "bob")
    state = parse_qs(urlsplit(a.post(f"{API}/connections/github/start", json={}).json()["url"]).query)["state"][0]
    # Another member can't finish Anna's flow (login CSRF / account mix-up), nor a tampered or wrong-provider one
    assert b.post(f"{API}/connections/github/finish", json={"code": "c", "state": state}).status_code == 422
    assert a.post(f"{API}/connections/github/finish", json={"code": "c", "state": state[:-3] + "AAA"}).status_code == 422
    assert a.post(f"{API}/connections/gitlab/finish", json={"code": "c", "state": state}).status_code == 422
    assert not [c for c in github.calls if "access_token" in c["url"]]

    u = member("unverified@example.com", "unv")
    assert u.post(f"{API}/connections/github/start", json={}).status_code == 403
    assert member("x@example.com").get(f"{API}/connections/github/repos").status_code in (403, 422)


def test_not_configured_and_key_off(github, monkeypatch):
    b = verified("bob@example.com", "bob")
    assert b.post(f"{API}/connections/gitlab/start", json={"host": "gitlab.example.org"}).status_code == 404
    monkeypatch.setattr(get_settings(), "github_app_client_id", "")
    assert b.post(f"{API}/connections/github/start", json={}).status_code == 404
    listed = {p["host"]: p for p in b.get(f"{API}/connections").json()["providers"]}
    assert listed["github.com"]["configured"] is False and listed["github.com"]["manageUrl"] is None  # still shown, button disabled
    assert listed["gitlab.com"]["configured"] is True
    monkeypatch.setattr(get_settings(), "import_secret_key", "")
    assert b.post(f"{API}/connections/gitlab/start", json={}).status_code == 503
    assert b.get(f"{API}/connections").json()["enabled"] is False


def test_github_repo_list(github):
    b = verified("bob@example.com", "bob")
    assert b.get(f"{API}/connections/github/repos").status_code == 404  # not connected yet
    connect(b, github)
    r = b.get(f"{API}/connections/github/repos")
    assert r.status_code == 200, r.text
    body = r.json()
    assert [i["fullName"] for i in body["items"]] == ["octo/private-model", "acme/tool", "octo/old"]
    first = body["items"][0]
    assert first == {"fullName": "octo/private-model", "url": "https://github.com/octo/private-model", "private": True,
                     "description": "secret <b>weights</b>", "sizeBytes": 10240, "updatedAt": "2026-12-01T00:00:00Z"}
    assert body["account"] == "octo" and body["manageUrl"].endswith("/installations/new")
    assert [i["fullName"] for i in b.get(f"{API}/connections/github/repos", params={"q": "ACME"}).json()["items"]] == ["acme/tool"]
    assert all(c["headers"].get("Authorization") == "Bearer ghu_first" for c in github.calls if "installations" in c["url"])


def test_gitlab_connect_and_list(github):
    b = verified("bob@example.com", "bob")
    q = connect(b, github, "gitlab")
    assert q["scope"] == ["read_api read_repository"] and q["response_type"] == ["code"]
    items = b.get(f"{API}/connections/gitlab/repos", params={"q": "proj"}).json()["items"]
    assert items[0]["url"] == "https://gitlab.com/grp/sub/proj" and items[0]["private"] and items[0]["sizeBytes"] == 2048
    call = [c for c in github.calls if c["url"].endswith("/api/v4/projects")][0]
    assert call["params"]["search"] == "proj" and call["params"]["min_access_level"] == 20


def test_refresh_and_reconnect(github):
    b = verified("bob@example.com", "bob")
    connect(b, github)
    with SessionLocal() as db:
        db.execute(update(ProviderConnection).values(expires_at=now() - timedelta(minutes=1)))
        db.commit()
    assert b.get(f"{API}/connections/github/repos").status_code == 200
    refreshes = [c for c in github.calls if c["data"] and c["data"].get("grant_type") == "refresh_token"]
    assert len(refreshes) == 1 and refreshes[0]["data"]["refresh_token"] == "ghr_refresh"
    with SessionLocal() as db:
        conn = db.scalar(select(ProviderConnection))
        assert secretbox.decrypt(conn.access_token_enc, f"conn:{conn.user_id}:github.com") == "ghu_second"
        assert conn.expires_at > now()

    # A refused refresh means "connect again", with a code the website understands
    github.refresh_ok = False
    connections._cache.clear()
    with SessionLocal() as db:
        db.execute(update(ProviderConnection).values(expires_at=now() - timedelta(minutes=1)))
        db.commit()
    r = b.get(f"{API}/connections/github/repos")
    assert r.status_code == 409 and r.json()["code"] == "reconnect"


def test_disconnect_revokes(github):
    b = verified("bob@example.com", "bob")
    connect(b, github)
    assert b.delete(f"{API}/connections/github").status_code == 204
    revoke = [c for c in github.calls if c["url"].endswith("/applications/Iv1.test/grant")]
    assert revoke and revoke[0]["method"] == "DELETE" and revoke[0]["json"] == {"access_token": "ghu_first"}
    assert revoke[0]["auth"] == ("Iv1.test", "gh-client-secret")
    with SessionLocal() as db:
        assert db.scalar(select(ProviderConnection)) is None
        assert db.scalar(select(AuditLog).where(AuditLog.action == "connection.delete"))
    assert b.delete(f"{API}/connections/github").status_code == 404


def test_import_with_connected_account(src, monkeypatch):
    """The local test server stands in for a self-hosted GitLab the member connected."""
    url, token = src
    monkeypatch.setattr(get_settings(), "gitlab_self_hosted", "127.0.0.1=cid:csecret")
    b = verified("bob@example.com", "bob")
    r = b.post(f"{API}/imports/preview", json={"url": url, "useConnection": True})
    assert r.status_code == 422 and "connect your" in r.json()["detail"]

    with SessionLocal() as db:
        bob = db.scalar(select(User).where(User.username == "bob"))
        db.add(ProviderConnection(user_id=bob.id, provider="gitlab", host="127.0.0.1", provider_user_id="1", login="bob-gl",
                                  access_token_enc=secretbox.encrypt(token, f"conn:{bob.id}:127.0.0.1")))
        db.commit()
    r = b.post(f"{API}/imports/preview", json={"url": url, "useConnection": True})
    assert r.status_code == 200, r.text
    assert r.json()["auth"] == "connection"
    r = b.post(f"{API}/imports", json={"url": url, "name": "via-conn", "visibility": "private", "useConnection": True})
    assert r.status_code == 201, r.text
    importer.run_next()
    row = job_row(r.json()["id"])
    assert row.status is ImportStatus.done and row.auth == "connection" and row.token_enc is None


def test_self_hosted_gitlab_is_allowed(monkeypatch):
    monkeypatch.setattr(get_settings(), "import_allow_local", False)
    monkeypatch.setattr(get_settings(), "gitlab_self_hosted", "git.corp.example=id:secret, bad-entry")
    s = importer.parse_source("https://git.corp.example/grp/proj/-/tree/main")
    assert s.provider == "gitlab" and s.clone_url == "https://git.corp.example/grp/proj.git"
    assert [a.host for a in connections.apps()] == ["git.corp.example"]
