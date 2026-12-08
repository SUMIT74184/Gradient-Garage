"""Importing repositories (docs/import-plan.md). Sources are repos on the local test git server."""

import os
import socket
import tempfile
import time
import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select, update

from app.config import get_settings
from app.db import SessionLocal
from app.errors import Invalid
from app.main import app
from app.models import AuditLog, ImportStatus, RepoImport, User
from app.services import git, importer
from app.services.auth import now
from tests.test_repos import API, create, member, run_git, server  # noqa: F401  (server is a fixture)


def verified(email: str, username: str | None = None) -> TestClient:
    c = member(email, username)
    with SessionLocal() as db:
        db.execute(update(User).where(User.email == email).values(email_verified_at=func.now()))
        db.commit()
    return c


def push_source(server: str, *, name: str = "src", files: dict[str, bytes] | None = None) -> str:
    """alice/<name> on the test server: main (2 commits) + feature/x, tag v1, and a refs/pull ref."""
    a = member("alice@example.com", "alice")
    repo = create(a, name=name, readme=False)
    tok = a.post(f"{API}/auth/me/tokens", json={"name": "w", "scope": "write"}).json()["token"]
    host = server.removeprefix("http://")
    with tempfile.TemporaryDirectory() as tmp:
        run_git("init", "-q", "-b", "main", tmp)
        for path, data in {"README.md": b"# Source\n", "model.py": b"import torch\n", **(files or {})}.items():
            with open(f"{tmp}/{path}", "wb") as f:
                f.write(data)
        run_git("add", ".", cwd=tmp)
        run_git("commit", "-qm", "First", cwd=tmp)
        with open(f"{tmp}/train.py", "w") as f:
            f.write("print('train')\n")
        run_git("add", ".", cwd=tmp)
        run_git("commit", "-qm", "Second", cwd=tmp)
        run_git("tag", "-a", "v1", "-m", "release", cwd=tmp)
        run_git("checkout", "-qb", "feature/x", cwd=tmp)
        run_git("commit", "-q", "--allow-empty", "-m", "Feature", cwd=tmp)
        run_git("push", "--quiet", f"http://x:{tok}@{host}/git/alice/{name}.git", "main", "feature/x", "v1", cwd=tmp)
    # A ref that GitHub-style servers have but that must never be copied
    path = git.repo_dir(repo["id"])
    git.git(path, "update-ref", "refs/pull/1/head", git.branch_sha(path, "main"))
    return f"{server}/git/alice/{name}.git"


def start(c: TestClient, url: str, name: str = "copy", **over) -> dict:
    r = c.post(f"{API}/imports", json={"url": url, "name": name, "visibility": "public", "confirmRights": True, **over})
    assert r.status_code == 201, r.text
    return r.json()


def leftovers() -> list[str]:
    return [p.name for p in importer.imports_dir().iterdir()]


# ---------- addresses ----------


@pytest.fixture
def strict(monkeypatch):
    """Production rules: no local sources."""
    monkeypatch.setattr(get_settings(), "import_allow_local", False)


@pytest.mark.parametrize(
    "url, provider, path, clone, name, kind",
    [
        ("https://github.com/Owner/Repo", "github", "Owner/Repo", "https://github.com/Owner/Repo.git", "Repo", "code"),
        ("github.com/o/r.git", "github", "o/r", "https://github.com/o/r.git", "r", "code"),
        ("https://www.github.com/o/r/tree/main/src?tab=readme#x", "github", "o/r", "https://github.com/o/r.git", "r", "code"),
        ("https://github.com/o/.github", "github", "o/.github", "https://github.com/o/.github.git", "github", "code"),
        ("https://gitlab.com/g/sub/proj/-/tree/main", "gitlab", "g/sub/proj", "https://gitlab.com/g/sub/proj.git", "proj", "code"),
        ("https://huggingface.co/datasets/o/d", "huggingface", "datasets/o/d", "https://huggingface.co/datasets/o/d", "d", "dataset"),
        ("https://hf.co/o/m/blob/main/config.json", "huggingface", "o/m", "https://huggingface.co/o/m", "m", "model"),
    ],
)
def test_parse_source_accepts(strict, url, provider, path, clone, name, kind):
    s = importer.parse_source(url)
    assert (s.provider, s.path, s.clone_url, s.name, s.kind.value) == (provider, path, clone, name, kind)


@pytest.mark.parametrize(
    "url",
    [
        "", "http://github.com/o/r", "https://github.com:8443/o/r", "https://tok@github.com/o/r", "https://x:tok@github.com/o/r",
        "https://evil.example.com/o/r", "https://127.0.0.1/o/r", "https://localhost/o/r", "https://169.254.169.254/latest/meta-data",
        "https://[::1]/o/r", "https://db:5432/o/r", "git@github.com:o/r.git", "ssh://git@github.com/o/r", "file:///etc/passwd",
        "ext::sh -c id", "https://github.com/o", "https://github.com/-o/r", "https://github.com/o/r%2F..", "https://github.com/../r",
        "https://gіthub.com/o/r", "https://github.com/o/r x", "https://github.com.evil.com/o/r", "https://huggingface.co/gpt2",
    ],
)
def test_parse_source_refuses(strict, url):
    with pytest.raises(Invalid):
        importer.parse_source(url)


def test_extra_hosts_and_private_addresses(strict, monkeypatch):
    monkeypatch.setattr(get_settings(), "import_extra_hosts", "git.example.org")
    s = importer.parse_source("https://git.example.org/team/proj")
    assert s.provider == "git" and s.clone_url == "https://git.example.org/team/proj.git"

    # A host that resolves to a private / loopback / mapped address is refused before git runs
    for ip in ("10.0.0.5", "127.0.0.1", "169.254.169.254", "100.64.0.1", "::1", "::ffff:127.0.0.1", "fd00::1"):
        fam = socket.AF_INET6 if ":" in ip else socket.AF_INET
        monkeypatch.setattr(socket, "getaddrinfo", lambda *a, ip=ip, fam=fam, **k: [(fam, socket.SOCK_STREAM, 6, "", (ip, 443))])
        with pytest.raises(importer.ImportFailed, match="private or reserved"):
            importer.resolve_public(s)


def test_net_config_is_locked_down(strict):
    cfg = importer.net_config(importer.parse_source("https://github.com/o/r"), None)
    flat = " ".join(cfg)
    for must in ("protocol.allow=never", "protocol.https.allow=always", "http.followRedirects=false", "core.hooksPath=/dev/null",
                 "fetch.fsckObjects=true", "credential.helper="):
        assert must in flat
    assert "protocol.http.allow" not in flat and "protocol.file" not in flat


def test_scrub_removes_credentials():
    out = importer.scrub("fatal: https://bob:s3cret@github.com/o/r\nAuthorization: Basic eDpzM2NyZXQ=\nuse s3cret", ("s3cret",))
    assert "s3cret" not in out and "eDpzM2NyZXQ=" not in out and "bob:" not in out


# ---------- who may import ----------


def test_only_verified_members_with_a_username(server):
    url = f"{server}/git/alice/src.git"
    unverified = member("u@example.com", "unv")
    for r in (unverified.post(f"{API}/imports/preview", json={"url": url}),
              unverified.post(f"{API}/imports", json={"url": url, "name": "x", "confirmRights": True})):
        assert r.status_code == 403 and "confirm your email" in r.json()["detail"]
    no_name = verified("n@example.com")
    r = no_name.post(f"{API}/imports", json={"url": url, "name": "x", "confirmRights": True})
    assert r.status_code == 422 and "username" in r.json()["detail"]
    assert TestClient(app).post(f"{API}/imports", json={"url": url, "name": "x"}).status_code == 401


def test_public_import_needs_rights_confirmation(server):
    b = verified("b@example.com", "bob")
    r = b.post(f"{API}/imports", json={"url": f"{server}/git/alice/src.git", "name": "x", "visibility": "public"})
    assert r.status_code == 422 and r.json()["errors"][0]["loc"] == ["confirmRights"]
    assert b.post(f"{API}/imports", json={"url": f"{server}/git/alice/src.git", "name": "x", "visibility": "private"}).status_code == 201


# ---------- the import itself ----------


def test_import_end_to_end(server, anon):
    url = push_source(server)
    b = verified("b@example.com", "bob")

    p = b.post(f"{API}/imports/preview", json={"url": url})
    assert p.status_code == 200, p.text
    p = p.json()
    assert (p["name"], p["branches"], p["tags"], p["defaultBranch"], p["empty"]) == ("src", 2, 1, "main", False)
    assert p["provider"] == "git" and p["sourceName"] == "git/alice/src"

    job = start(b, url, kind="model", description="Copied")
    assert job["status"] == "queued" and job["repo"] is None
    # Not visible anywhere until it's done
    assert anon.get(f"{API}/repos/bob/copy").status_code == 404

    assert importer.run_next() == uuid.UUID(job["id"])
    job = b.get(f"{API}/imports/{job['id']}").json()
    assert job["status"] == "done", job
    assert job["repo"] == {"fullName": "bob/copy"} and job["error"] is None and job["warnings"] == []

    info = anon.get(f"{API}/repos/bob/copy").json()
    assert info["branches"] == ["main", "feature/x"] and info["tags"] == ["v1"] and info["defaultBranch"] == "main"
    assert info["kind"] == "model" and info["description"] == "Copied" and info["visibility"] == "public"
    assert info["source"]["url"] == url.removesuffix(".git") and info["source"]["importedAt"]
    assert info["sizeBytes"] > 0

    # Same history as the source, and only branches + tags came over
    with SessionLocal() as db:
        repo_id = db.scalar(select(RepoImport.repo_id).where(RepoImport.id == uuid.UUID(job["id"])))
        audit = db.scalar(select(AuditLog).where(AuditLog.action == "repo.import"))
    dest = git.repo_dir(repo_id)
    src_info = anon.get(f"{API}/repos/alice/src").json()
    src_path = git.repo_dir(src_info["id"])
    assert git.branch_sha(dest, "main") == git.branch_sha(src_path, "main")
    assert all(not r.name.startswith("pull/") for r in git.refs(dest))
    assert b"refs/pull" not in git.git(dest, "for-each-ref")
    # No remote URL stored in the repo's config
    assert url not in (dest / "config").read_text()
    assert audit is not None and audit.entity_label == "bob/copy"

    # Browsing and cloning the imported repo work like any other
    tree = anon.get(f"{API}/repos/bob/copy/tree").json()
    assert {e["name"] for e in tree["entries"]} == {"README.md", "model.py", "train.py"}
    with tempfile.TemporaryDirectory() as tmp:
        run_git("clone", "--quiet", f"{server}/git/bob/copy.git", f"{tmp}/c")
        assert os.path.exists(f"{tmp}/c/train.py")

    assert leftovers() == []
    assert [j["id"] for j in b.get(f"{API}/imports").json()["items"]] == [job["id"]]


def test_import_refuses_big_files(server, monkeypatch):
    # The source server accepts the 2 MB file; our import limit (1 MB in tests) refuses it
    monkeypatch.setattr(get_settings(), "repo_max_file_mb", 5)
    url = push_source(server, files={"weights.bin": os.urandom(2 * 1024 * 1024)})
    monkeypatch.setattr(get_settings(), "repo_max_file_mb", 1)
    b = verified("b@example.com", "bob")
    job = start(b, url)
    importer.run_next()
    job = b.get(f"{API}/imports/{job['id']}").json()
    assert job["status"] == "failed" and "weights.bin" in job["error"] and "1 MB" in job["error"]
    assert b.get(f"{API}/repos/bob/copy").status_code == 404
    assert leftovers() == []


def test_import_size_cap(server, monkeypatch):
    url = push_source(server, files={"data.bin": os.urandom(400 * 1024)})
    monkeypatch.setattr(get_settings(), "import_max_mb", 0.1)
    b = verified("b@example.com", "bob")
    job = start(b, url)
    importer.run_next()
    job = b.get(f"{API}/imports/{job['id']}").json()
    assert job["status"] == "failed" and "MB" in job["error"], job
    assert b.get(f"{API}/repos/bob/copy").status_code == 404
    assert leftovers() == []


def test_missing_source(server):
    b = verified("b@example.com", "bob")
    url = f"{server}/git/alice/nothing-here.git"
    r = b.post(f"{API}/imports/preview", json={"url": url})
    assert r.status_code == 422 and "not found" in r.json()["detail"].lower()
    job = start(b, url)
    importer.run_next()
    job = b.get(f"{API}/imports/{job['id']}").json()
    assert job["status"] == "failed" and "not found" in job["error"].lower()


def test_private_source_without_token_is_not_found(server):
    a = member("alice@example.com", "alice")
    create(a, name="secret", visibility="private")
    b = verified("b@example.com", "bob")
    r = b.post(f"{API}/imports/preview", json={"url": f"{server}/git/alice/secret.git"})
    assert r.status_code == 422 and "private" in r.json()["detail"]


def test_name_taken_while_importing(server):
    url = push_source(server)
    b = verified("b@example.com", "bob")
    job = start(b, url)
    create(b, name="copy")  # the member makes a repo with the same name meanwhile
    importer.run_next()
    job = b.get(f"{API}/imports/{job['id']}").json()
    assert job["status"] == "failed" and "was created while" in job["error"]
    assert b.get(f"{API}/repos/bob/copy").json()["source"] is None  # the other repo is untouched
    assert leftovers() == []


def test_one_import_at_a_time_cancel_and_privacy(server, monkeypatch):
    url = f"{server}/git/alice/src.git"
    b = verified("b@example.com", "bob")
    job = start(b, url)
    r = b.post(f"{API}/imports", json={"url": url, "name": "other", "confirmRights": True})
    assert r.status_code == 409 and "in progress" in r.json()["detail"]
    # Name already used by an existing repo
    create(b, name="mine")
    assert b.post(f"{API}/imports", json={"url": url, "name": "MINE", "confirmRights": True}).status_code == 409

    # Other people can't see or cancel it
    c = verified("c@example.com", "carol")
    assert c.get(f"{API}/imports/{job['id']}").status_code == 404
    assert c.post(f"{API}/imports/{job['id']}/cancel").status_code == 404
    assert c.get(f"{API}/imports/not-a-uuid").status_code == 422

    r = b.post(f"{API}/imports/{job['id']}/cancel")
    assert r.status_code == 200 and r.json()["status"] == "canceled"
    assert importer.run_next() is None  # nothing queued any more

    # Daily limit
    monkeypatch.setattr(get_settings(), "import_daily_limit", 1)
    assert b.post(f"{API}/imports", json={"url": url, "name": "again", "confirmRights": True}).status_code == 429


def test_concurrency_limit(server, monkeypatch):
    monkeypatch.setattr(get_settings(), "import_concurrency", 1)
    b = verified("b@example.com", "bob")
    c = verified("c@example.com", "carol")
    j1 = start(b, f"{server}/git/alice/src.git")
    j2 = start(c, f"{server}/git/alice/src.git")
    with SessionLocal() as db:
        assert importer.claim(db) == uuid.UUID(j1["id"])
    with SessionLocal() as db:
        assert importer.claim(db) is None  # one is running already
        assert db.get(RepoImport, uuid.UUID(j2["id"])).status is ImportStatus.queued


def test_cancel_while_running_stops_the_job(server):
    url = push_source(server)
    b = verified("b@example.com", "bob")
    job = start(b, url)
    with SessionLocal() as db:
        job_id = importer.claim(db)
    b.post(f"{API}/imports/{job['id']}/cancel")
    importer.run_job(job_id)
    job = b.get(f"{API}/imports/{job['id']}").json()
    assert job["status"] == "canceled" and job["repo"] is None
    assert b.get(f"{API}/repos/bob/copy").status_code == 404
    assert leftovers() == []


def test_recover_interrupted_jobs(server):
    b = verified("b@example.com", "bob")
    job = start(b, f"{server}/git/alice/src.git")
    with SessionLocal() as db:
        job_id = importer.claim(db)
        db.execute(update(RepoImport).where(RepoImport.id == job_id).values(heartbeat_at=now() - timedelta(minutes=10)))
        db.commit()
    work = importer.work_dir(job_id)
    work.mkdir()
    orphan = importer.imports_dir() / f"{uuid.uuid4()}.git"
    orphan.mkdir()
    old = time.time() - 3600
    os.utime(work, (old, old))
    os.utime(orphan, (old, old))

    assert importer.recover() == 1
    job = b.get(f"{API}/imports/{job['id']}").json()
    assert job["status"] == "failed" and "interrupted" in job["error"]
    assert leftovers() == []
