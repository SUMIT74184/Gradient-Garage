import base64
import os
import socket
import subprocess
import tempfile
import threading
import time

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import ADMIN, make_model, make_user

API = "/api/v1"


def member(email: str, username: str | None = None) -> TestClient:
    _, token = make_user(email=email, role="member")
    c = TestClient(app, headers={"Authorization": f"Bearer {token}"})
    if username:
        r = c.put(f"{API}/auth/me/username", json={"username": username})
        assert r.status_code == 200, r.text
    return c


def create(c: TestClient, name="nova", **over) -> dict:
    r = c.post(f"{API}/repos", json={"name": name, "description": "A small model", **over})
    assert r.status_code == 201, r.text
    return r.json()


# ---------- usernames ----------


def test_username_rules():
    a = member("a@example.com")
    assert a.put(f"{API}/auth/me/username", json={"username": "Alice"}).json()["username"] == "alice"
    assert a.put(f"{API}/auth/me/username", json={"username": "explore"}).status_code == 422
    # Site sections live at /<name>, so they can't be usernames
    for taken_by_site in ("checkpoints", "playground", "corpus", "toolkit", "compare"):
        assert a.put(f"{API}/auth/me/username", json={"username": taken_by_site}).status_code == 422
    assert a.put(f"{API}/auth/me/username", json={"username": "-bad"}).status_code == 422
    assert a.put(f"{API}/auth/me/username", json={"username": "a--b"}).status_code == 422
    b = member("b@example.com")
    r = b.put(f"{API}/auth/me/username", json={"username": "ALICE"})
    assert r.status_code == 409 and r.json()["detail"] == "that username is taken"
    # Can't rename once you own repos (it would break clone URLs)
    create(a)
    assert a.put(f"{API}/auth/me/username", json={"username": "alice2"}).status_code == 409


def test_repo_needs_username():
    c = member("x@example.com")
    r = c.post(f"{API}/repos", json={"name": "nova"})
    assert r.status_code == 422 and "username" in r.json()["detail"]


# ---------- create, browse, visibility ----------


def test_create_and_browse(anon):
    a = member("a@example.com", "alice")
    repo = create(a, kind="model")
    assert repo["fullName"] == "alice/nova" and repo["kind"] == "model" and repo["defaultBranch"] == "main"
    assert repo["viewer"]["canWrite"] is True

    info = anon.get(f"{API}/repos/alice/NOVA").json()
    assert info["name"] == "nova" and info["empty"] is False and info["branches"] == ["main"]
    assert info["viewer"]["canWrite"] is False

    tree = anon.get(f"{API}/repos/alice/nova/tree").json()
    assert tree["ref"] == "main" and tree["type"] == "dir"
    assert [e["name"] for e in tree["entries"]] == ["README.md"]
    assert tree["entries"][0]["lastCommit"]["subject"] == "Initial commit"
    assert tree["readme"]["text"].startswith("# nova")
    assert tree["commitCount"] == 1

    blob = anon.get(f"{API}/repos/alice/nova/blob", params={"spec": "main/README.md"}).json()
    assert blob["text"].startswith("# nova") and blob["binary"] is False
    raw = anon.get(f"{API}/repos/alice/nova/raw", params={"spec": "main/README.md"})
    assert raw.status_code == 200 and raw.text.startswith("# nova")
    assert raw.headers["content-type"].startswith("text/plain")
    assert "sandbox" in raw.headers["content-security-policy"]

    z = anon.get(f"{API}/repos/alice/nova/archive", params={"ref": "main"})
    assert z.status_code == 200 and z.content[:2] == b"PK"

    assert anon.get(f"{API}/repos/alice/nova/tree", params={"spec": "nope"}).status_code == 404
    assert anon.get(f"{API}/repos/alice/nova/tree", params={"spec": "main/missing"}).status_code == 404
    assert anon.get(f"{API}/repos/alice/nova/blob", params={"spec": "main/../x"}).status_code == 422


def test_empty_repo(anon):
    a = member("a@example.com", "alice")
    create(a, readme=False)
    assert anon.get(f"{API}/repos/alice/nova").json()["empty"] is True
    r = anon.get(f"{API}/repos/alice/nova/tree")
    assert r.status_code == 404 and r.json()["empty"] is True


def test_private_repo_visibility(anon, client):
    a = member("a@example.com", "alice")
    create(a, name="secret", visibility="private")
    b = member("b@example.com", "bob")
    assert a.get(f"{API}/repos/alice/secret").status_code == 200
    assert anon.get(f"{API}/repos/alice/secret").status_code == 404
    assert b.get(f"{API}/repos/alice/secret/tree").status_code == 404
    # The team can see it (moderation) but not change it
    assert client.get(f"{API}/repos/alice/secret").status_code == 200
    assert client.patch(f"{API}/repos/alice/secret", json={"description": "x"}).status_code == 403
    # Not in Explore; in the owner's own profile only
    assert anon.get(f"{API}/repos").json()["total"] == 0
    assert anon.get(f"{API}/users/alice").json()["repos"]["total"] == 0
    assert a.get(f"{API}/users/alice").json()["repos"]["total"] == 1
    # Making it public shows it
    assert a.patch(f"{API}/repos/alice/secret", json={"visibility": "public"}).status_code == 200
    assert anon.get(f"{API}/repos").json()["total"] == 1


def test_duplicate_and_bad_names():
    a = member("a@example.com", "alice")
    create(a)
    assert a.post(f"{API}/repos", json={"name": "NOVA"}).status_code == 409
    for bad in ["", ".hidden", "x.git", "a/b", "sp ace"]:
        assert a.post(f"{API}/repos", json={"name": bad}).status_code == 422, bad


def test_update_rename_and_delete(anon, client):
    a = member("a@example.com", "alice")
    create(a)
    r = a.patch(f"{API}/repos/alice/nova", json={"name": "nova-2", "kind": "dataset", "description": "Renamed"})
    assert r.status_code == 200 and r.json()["fullName"] == "alice/nova-2"
    assert anon.get(f"{API}/repos/alice/nova").status_code == 404
    assert a.patch(f"{API}/repos/alice/nova-2", json={"defaultBranch": "nope"}).status_code == 422
    b = member("b@example.com", "bob")
    assert b.delete(f"{API}/repos/alice/nova-2").status_code == 403
    assert a.delete(f"{API}/repos/alice/nova-2").status_code == 204
    assert anon.get(f"{API}/repos/alice/nova-2").status_code == 404
    # A team Owner can remove any repo
    create(a, name="spam")
    assert client.delete(f"{API}/repos/alice/spam").status_code == 204


# ---------- browser commits ----------


def test_upload_edit_rename_delete(anon):
    a = member("a@example.com", "alice")
    create(a)
    files = [("files", ("train.py", b"print('hi')\n")), ("files", ("cfg.json", b"{}\n")), ("files", ("w.bin", b"\x00\x01\x02"))]
    r = a.post(f"{API}/repos/alice/nova/upload", files=files, data={"paths": ["src/train.py", "src/cfg.json", "weights/w.bin"], "message": "Add code"})
    assert r.status_code == 200, r.text
    tree = anon.get(f"{API}/repos/alice/nova/tree").json()
    assert [e["name"] for e in tree["entries"]] == ["src", "weights", "README.md"]
    assert tree["entries"][0]["lastCommit"]["subject"] == "Add code"
    sub = anon.get(f"{API}/repos/alice/nova/tree", params={"spec": "main/src"}).json()
    assert [e["name"] for e in sub["entries"]] == ["cfg.json", "train.py"]
    assert anon.get(f"{API}/repos/alice/nova/blob", params={"spec": "main/weights/w.bin"}).json()["binary"] is True
    # Tree URL on a file says so, and vice versa
    assert anon.get(f"{API}/repos/alice/nova/tree", params={"spec": "main/src/train.py"}).json()["type"] == "file"
    assert anon.get(f"{API}/repos/alice/nova/blob", params={"spec": "main/src"}).json()["type"] == "dir"

    head = anon.get(f"{API}/repos/alice/nova/commits").json()["commits"][0]["sha"]
    ok = a.post(f"{API}/repos/alice/nova/files", json={"action": "update", "path": "src/train.py", "content": "print('bye')\n", "expectedHead": head})
    assert ok.status_code == 200, ok.text
    # The same stale head again: someone else changed the branch
    stale = a.post(f"{API}/repos/alice/nova/files", json={"action": "update", "path": "src/train.py", "content": "x", "expectedHead": head})
    assert stale.status_code == 409
    same = a.post(f"{API}/repos/alice/nova/files", json={"action": "update", "path": "src/train.py", "content": "print('bye')\n"})
    assert same.status_code == 422 and same.json()["detail"] == "nothing changed"

    assert a.post(f"{API}/repos/alice/nova/files", json={"action": "create", "path": "src/train.py", "content": "x"}).status_code == 422
    assert a.post(f"{API}/repos/alice/nova/files", json={"action": "update", "path": "src/main.py", "previousPath": "src/train.py", "content": "print('bye')\n"}).status_code == 200
    assert a.post(f"{API}/repos/alice/nova/files", json={"action": "delete", "path": "weights"}).status_code == 200
    names = [e["name"] for e in anon.get(f"{API}/repos/alice/nova/tree").json()["entries"]]
    assert names == ["src", "README.md"]
    assert a.post(f"{API}/repos/alice/nova/files", json={"action": "create", "path": ".git/config", "content": "x"}).status_code == 422

    log = anon.get(f"{API}/repos/alice/nova/commits").json()
    assert [c["subject"] for c in log["commits"]] == ["Delete weights", "Rename src/train.py to src/main.py", "Update src/train.py", "Add code", "Initial commit"]
    # Commits never carry the real email
    assert log["commits"][0]["authorEmail"] == "alice@users.noreply.localhost"
    path_log = anon.get(f"{API}/repos/alice/nova/commits", params={"spec": "main/src/main.py"}).json()
    assert [c["subject"] for c in path_log["commits"]] == ["Rename src/train.py to src/main.py"]

    detail = anon.get(f"{API}/repos/alice/nova/commit/{log['commits'][2]['sha'][:10]}").json()
    f = detail["diff"]["files"][0]
    assert f["path"] == "src/train.py" and f["status"] == "modified" and f["additions"] == 1 and f["deletions"] == 1
    assert "-print('hi')" in f["patch"] and "+print('bye')" in f["patch"]
    rename = anon.get(f"{API}/repos/alice/nova/commit/{log['commits'][1]['sha']}").json()["diff"]["files"][0]
    assert rename["status"] == "renamed" and rename["oldPath"] == "src/train.py"
    root = anon.get(f"{API}/repos/alice/nova/commit/{log['commits'][-1]['sha']}").json()["diff"]["files"][0]
    assert root["status"] == "added" and root["path"] == "README.md"


def test_upload_size_limit_and_permissions(anon):
    a = member("a@example.com", "alice")
    create(a)
    big = b"x" * (1024 * 1024 + 1)  # tests run with REPO_MAX_FILE_MB=1
    r = a.post(f"{API}/repos/alice/nova/upload", files=[("files", ("big.bin", big))])
    assert r.status_code == 422 and "larger than 1 MB" in r.json()["detail"]
    b = member("b@example.com", "bob")
    assert b.post(f"{API}/repos/alice/nova/upload", files=[("files", ("a.txt", b"x"))]).status_code == 403
    assert anon.post(f"{API}/repos/alice/nova/upload", files=[("files", ("a.txt", b"x"))]).status_code == 401


def test_upload_into_empty_repo(anon):
    a = member("a@example.com", "alice")
    create(a, readme=False)
    r = a.post(f"{API}/repos/alice/nova/upload", files=[("files", ("a.txt", b"x"))], data={"dir": "docs"})
    assert r.status_code == 200, r.text
    assert anon.get(f"{API}/repos/alice/nova").json()["empty"] is False
    assert anon.get(f"{API}/repos/alice/nova/blob", params={"spec": "main/docs/a.txt"}).json()["text"] == "x"


# ---------- explore, stars, profile ----------


def test_explore_stars_profile(anon):
    a = member("a@example.com", "alice")
    b = member("b@example.com", "bob")
    create(a, name="nova", kind="model")
    create(a, name="pets", kind="dataset", description="Cats and dogs")
    create(b, name="tools", kind="code")
    assert anon.get(f"{API}/repos").json()["total"] == 3
    assert [r["name"] for r in anon.get(f"{API}/repos", params={"kind": "dataset"}).json()["items"]] == ["pets"]
    assert [r["name"] for r in anon.get(f"{API}/repos", params={"q": "dogs"}).json()["items"]] == ["pets"]
    assert anon.get(f"{API}/repos", params={"q": "bob"}).json()["total"] == 1
    assert anon.get(f"{API}/repos", params={"q": "%"}).json()["total"] == 0

    assert b.put(f"{API}/repos/alice/nova/star", json={"starred": True}).json()["stars"] == 1
    assert b.put(f"{API}/repos/alice/nova/star", json={"starred": True}).json()["stars"] == 1
    assert b.get(f"{API}/repos/alice/nova").json()["viewer"]["starred"] is True
    assert anon.get(f"{API}/repos", params={"sort": "stars"}).json()["items"][0]["name"] == "nova"
    assert [r["fullName"] for r in b.get(f"{API}/auth/me/stars").json()] == ["alice/nova"]
    assert b.put(f"{API}/repos/alice/nova/star", json={"starred": False}).json()["stars"] == 0
    assert anon.put(f"{API}/repos/alice/nova/star", json={"starred": True}).status_code == 401

    prof = anon.get(f"{API}/users/alice").json()
    assert prof["user"]["username"] == "alice" and prof["repos"]["total"] == 2 and prof["isMe"] is False
    assert "email" not in prof["user"]
    assert anon.get(f"{API}/users/nobody").status_code == 404


# ---------- tokens ----------


def test_tokens():
    a = member("a@example.com", "alice")
    r = a.post(f"{API}/auth/me/tokens", json={"name": "laptop", "scope": "write"})
    assert r.status_code == 201
    body = r.json()
    assert body["token"].startswith("gg_") and body["prefix"] == body["token"][:10]
    listed = a.get(f"{API}/auth/me/tokens").json()
    assert len(listed) == 1 and "token" not in listed[0]
    b = member("b@example.com", "bob")
    assert b.delete(f"{API}/auth/me/tokens/{body['id']}").status_code == 404
    assert a.delete(f"{API}/auth/me/tokens/{body['id']}").status_code == 204
    assert a.get(f"{API}/auth/me/tokens").json() == []


# ---------- catalog link ----------


def test_link_repo_to_catalog(client, anon):
    a = member("a@example.com", "alice")
    create(a)
    create(a, name="hidden", visibility="private")
    item = make_model(client)
    assert client.put(f"{ADMIN}/content/{item['id']}/repo", json={"repo": "alice/hidden"}).status_code == 422
    assert client.put(f"{ADMIN}/content/{item['id']}/repo", json={"repo": "alice/missing"}).status_code == 404
    r = client.put(f"{ADMIN}/content/{item['id']}/repo", json={"repo": "alice/nova"})
    assert r.status_code == 200 and r.json()["hostedRepo"] == "alice/nova"
    assert client.get(f"{ADMIN}/content/{item['id']}").json()["hostedRepo"] == "alice/nova"
    v = client.get(f"{ADMIN}/content/{item['id']}").json()["version"]
    assert client.post(f"{ADMIN}/content/{item['id']}/publish", json={"version": v}).status_code == 200
    hub = anon.get(f"{API}/public/hub").json()
    assert hub["models"][0]["hostedRepo"] == "alice/nova"
    assert anon.get(f"{API}/repos/alice/nova").json()["catalog"]["id"] == "acme/nova"
    # Unlink
    client.put(f"{ADMIN}/content/{item['id']}/repo", json={"repo": None})
    assert "hostedRepo" not in anon.get(f"{API}/public/hub").json()["models"][0]
    # Members can't link
    assert a.put(f"{ADMIN}/content/{item['id']}/repo", json={"repo": "alice/nova"}).status_code == 403


# ---------- real git over HTTP ----------


@pytest.fixture(scope="module")
def server():
    import uvicorn

    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    srv = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning"))
    t = threading.Thread(target=srv.run, daemon=True)
    t.start()
    for _ in range(100):
        if srv.started:
            break
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}"
    srv.should_exit = True
    t.join(5)


def run_git(*args: str, cwd: str | None = None, check: bool = True) -> subprocess.CompletedProcess:
    env = {
        "PATH": os.environ["PATH"], "HOME": tempfile.gettempdir(), "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull,
        "GIT_TERMINAL_PROMPT": "0", "GIT_AUTHOR_NAME": "Alice", "GIT_AUTHOR_EMAIL": "alice@example.com",
        "GIT_COMMITTER_NAME": "Alice", "GIT_COMMITTER_EMAIL": "alice@example.com",
    }
    p = subprocess.run(["git", *args], cwd=cwd, env=env, capture_output=True, text=True, timeout=60)
    if check and p.returncode != 0:
        raise AssertionError(f"git {' '.join(args)} failed:\n{p.stderr}")
    return p


def test_git_clone_push(server, anon):
    a = member("a@example.com", "alice")
    create(a)
    write = a.post(f"{API}/auth/me/tokens", json={"name": "w", "scope": "write"}).json()["token"]
    read = a.post(f"{API}/auth/me/tokens", json={"name": "r", "scope": "read"}).json()["token"]
    host = server.removeprefix("http://")

    with tempfile.TemporaryDirectory() as tmp:
        # Anonymous clone of a public repo
        run_git("clone", "--quiet", f"{server}/git/alice/nova.git", f"{tmp}/c1")
        assert open(f"{tmp}/c1/README.md").read().startswith("# nova")

        # Push with a read-only token is refused, with a write token works
        work = f"{tmp}/c1"
        with open(f"{work}/model.py", "w") as f:
            f.write("import torch\n")
        run_git("add", ".", cwd=work)
        run_git("commit", "-qm", "Add model", cwd=work)
        p = run_git("push", f"http://x:{read}@{host}/git/alice/nova.git", "main", cwd=work, check=False)
        assert p.returncode != 0 and "read-only" in p.stderr
        run_git("push", "--quiet", f"http://x:{write}@{host}/git/alice/nova.git", "main", cwd=work)
        assert [e["name"] for e in anon.get(f"{API}/repos/alice/nova/tree").json()["entries"]] == ["model.py", "README.md"]
        assert anon.get(f"{API}/repos/alice/nova").json()["pushedAt"]

        # Branches and tags with slashes resolve in URLs
        run_git("checkout", "-qb", "feature/fast", cwd=work)
        with open(f"{work}/fast.py", "w") as f:
            f.write("x = 1\n")
        run_git("add", ".", cwd=work)
        run_git("commit", "-qm", "Fast path", cwd=work)
        run_git("tag", "-a", "v1.0", "-m", "first release", cwd=work)
        run_git("push", "--quiet", f"http://x:{write}@{host}/git/alice/nova.git", "feature/fast", "v1.0", cwd=work)
        info = anon.get(f"{API}/repos/alice/nova").json()
        assert info["branches"] == ["main", "feature/fast"] and info["tags"] == ["v1.0"]
        blob = anon.get(f"{API}/repos/alice/nova/blob", params={"spec": "feature/fast/fast.py"}).json()
        assert blob["ref"] == "feature/fast" and blob["path"] == "fast.py" and blob["text"] == "x = 1\n"
        assert anon.get(f"{API}/repos/alice/nova/tree", params={"spec": "v1.0"}).json()["refKind"] == "tag"

        # Files over the limit are refused by the server hook, and nothing moves
        with open(f"{work}/big.bin", "wb") as f:
            f.write(os.urandom(1024 * 1024 + 10))
        run_git("add", ".", cwd=work)
        run_git("commit", "-qm", "Big", cwd=work)
        p = run_git("push", f"http://x:{write}@{host}/git/alice/nova.git", "feature/fast", cwd=work, check=False)
        assert p.returncode != 0 and "big.bin" in p.stderr and "aren't accepted yet" in p.stderr
        assert "big.bin" not in [e["name"] for e in anon.get(f"{API}/repos/alice/nova/tree", params={"spec": "feature/fast"}).json()["entries"]]

        # Someone else's token can't push
        b = member("b@example.com", "bob")
        btok = b.post(f"{API}/auth/me/tokens", json={"name": "w", "scope": "write"}).json()["token"]
        run_git("reset", "-q", "--hard", "HEAD~1", cwd=work)
        p = run_git("push", f"http://x:{btok}@{host}/git/alice/nova.git", "feature/fast:other", cwd=work, check=False)
        assert p.returncode != 0 and "403" in p.stderr

        # Anonymous push asks for credentials
        p = run_git("push", f"{server}/git/alice/nova.git", "main", cwd=work, check=False)
        assert p.returncode != 0

    # Private repos need a token to clone; a wrong token is refused
    create(a, name="secret", visibility="private")
    with tempfile.TemporaryDirectory() as tmp:
        assert run_git("clone", "--quiet", f"{server}/git/alice/secret.git", f"{tmp}/x", check=False).returncode != 0
        assert run_git("clone", "--quiet", f"http://x:gg_wrong@{host}/git/alice/secret.git", f"{tmp}/y", check=False).returncode != 0
        assert run_git("clone", "--quiet", f"http://x:{btok}@{host}/git/alice/secret.git", f"{tmp}/z", check=False).returncode != 0
        run_git("clone", "--quiet", f"http://x:{read}@{host}/git/alice/secret.git", f"{tmp}/ok")
        assert os.path.exists(f"{tmp}/ok/README.md")


def test_git_push_to_new_repo_with_master(server, anon):
    """A repo created empty, first pushed with "master": that becomes the default branch."""
    a = member("a@example.com", "alice")
    create(a, readme=False)
    tok = a.post(f"{API}/auth/me/tokens", json={"name": "w", "scope": "write"}).json()["token"]
    host = server.removeprefix("http://")
    with tempfile.TemporaryDirectory() as tmp:
        run_git("init", "-q", "-b", "master", tmp)
        with open(f"{tmp}/a.txt", "w") as f:
            f.write("a\n")
        run_git("add", ".", cwd=tmp)
        run_git("commit", "-qm", "First", cwd=tmp)
        run_git("push", "--quiet", f"http://x:{tok}@{host}/git/alice/nova.git", "master", cwd=tmp)
    info = anon.get(f"{API}/repos/alice/nova").json()
    assert info["defaultBranch"] == "master" and info["empty"] is False
    assert anon.get(f"{API}/repos/alice/nova/tree").json()["entries"][0]["name"] == "a.txt"
    # Basic auth with the token as the username works too
    with tempfile.TemporaryDirectory() as tmp:
        run_git("clone", "--quiet", f"http://{tok}@{host}/git/alice/nova.git", f"{tmp}/c")


def test_bearer_basic_parsing():
    from app.routers.git_http import _token_from

    assert _token_from("Basic " + base64.b64encode(b"user:gg_abc").decode()) == "gg_abc"
    assert _token_from("Basic " + base64.b64encode(b"gg_abc:").decode()) == "gg_abc"
    assert _token_from("Bearer gg_xyz") == "gg_xyz"
    assert _token_from("Basic !!!") is None
    assert _token_from(None) is None


def test_username_race_is_a_conflict(monkeypatch):
    """Two people claiming one name at once: the unique index rejects the second, as a 409, not a 500."""
    from app.services import repos as svc

    member("race-a@example.com", username="racer")
    b = member("race-b@example.com")
    original = svc.set_username

    # As if b's request passed the "already taken" check before a's commit landed
    def unchecked(db, user, name):
        user.username = svc.check_username(name)
        return user

    monkeypatch.setattr(svc, "set_username", unchecked)
    r = b.put(f"{API}/auth/me/username", json={"username": "racer"})
    assert r.status_code == 409 and r.json()["detail"] == "that username is taken", r.text
    # The failed commit was rolled back, so b can still pick a free name
    monkeypatch.setattr(svc, "set_username", original)
    assert b.put(f"{API}/auth/me/username", json={"username": "racer-two"}).status_code == 200
