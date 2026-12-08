"""Thin, careful wrapper around the git CLI for bare repositories.

Every command:
- runs with our own config only (no system/global config, no prompts), so repo contents can't
  switch on diff drivers, hooks or anything else that executes code;
- gets refs, SHAs and paths as separate arguments after `--end-of-options` / `--`, never through a shell;
- has a size cap on what it returns.
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from app.config import get_settings
from app.errors import AppError, Conflict, Invalid, NotFound

ZERO = "0" * 40
SHA_RE = re.compile(r"^[0-9a-f]{4,40}$")
# Config forced on every git process
BASE_CONFIG = [
    "-c", "safe.directory=*",
    "-c", "core.quotePath=false",
    "-c", "core.hooksPath=/dev/null",
    "-c", "protocol.allow=never",
    "-c", "uploadpack.allowFilter=true",
    "-c", "gc.auto=0",
]
MAX_OUTPUT = 64 * 1024 * 1024


class GitError(AppError):
    status_code = 500


def _env(extra: dict[str, str] | None = None) -> dict[str, str]:
    env = {
        "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
        "LANG": "C.UTF-8",
        "LC_ALL": "C.UTF-8",
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": os.devnull,
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_ATTR_NOSYSTEM": "1",
        "HOME": tempfile.gettempdir(),
    }
    if extra:
        env.update(extra)
    return env


def repos_root() -> Path:
    root = Path(get_settings().repos_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def repo_dir(repo_id) -> Path:
    return repos_root() / f"{repo_id}.git"


def git(path: Path, *args: str, input: bytes | None = None, env: dict[str, str] | None = None,
        ok_codes: tuple[int, ...] = (0,), config: list[str] | None = None) -> bytes:
    """Run `git --git-dir=<path> <args>` and return stdout. Raises GitError on failure."""
    cmd = ["git", *BASE_CONFIG, *(config or []), f"--git-dir={path}", *args]
    proc = subprocess.run(cmd, input=input, capture_output=True, env=_env(env), timeout=120)
    if proc.returncode not in ok_codes:
        raise GitError(f"git {args[0]} failed: {proc.stderr.decode(errors='replace').strip()[:500]}")
    if len(proc.stdout) > MAX_OUTPUT:
        raise GitError("git output too large")
    return proc.stdout


# ---------- names ----------


def check_path(path: str, *, allow_empty: bool = True) -> str:
    """A path inside a repo: no leading slash, no '.', '..' or '.git' parts. Returns it normalised."""
    path = path.strip("/")
    if not path:
        if allow_empty:
            return ""
        raise Invalid("a file path is required")
    if len(path) > 4096 or "\0" in path or "\\" in path:
        raise Invalid("invalid path")
    parts = path.split("/")
    for p in parts:
        if p in ("", ".", "..") or p.lower() == ".git" or any(ord(c) < 32 for c in p):
            raise Invalid(f"invalid path: {path}")
    return "/".join(parts)


def check_branch(name: str) -> str:
    name = name.strip()
    if not name or len(name) > 200 or name.startswith("-"):
        raise Invalid("invalid branch name")
    out = subprocess.run(["git", "check-ref-format", "--branch", name], capture_output=True, env=_env())
    if out.returncode != 0:
        raise Invalid(f"invalid branch name: {name}")
    return name


# ---------- repo lifecycle ----------


def init(path: Path, default_branch: str) -> None:
    if path.exists():
        raise GitError("repository folder already exists")
    subprocess.run(
        ["git", *BASE_CONFIG, "init", "--quiet", "--bare", f"--initial-branch={default_branch}", str(path)],
        check=True, capture_output=True, env=_env(),
    )
    # Sensible server-side defaults
    for key, value in (
        ("receive.fsckObjects", "true"),
        ("receive.denyDeleteCurrent", "true"),
        ("http.receivepack", "true"),
        ("core.logAllRefUpdates", "false"),
    ):
        git(path, "config", key, value)
    # Sample hooks are never run (hooksPath is overridden), but they're clutter
    shutil.rmtree(path / "hooks", ignore_errors=True)


def remove(path: Path) -> None:
    if path.exists() and path.parent == repos_root():
        shutil.rmtree(path)


def set_head(path: Path, branch: str) -> None:
    git(path, "symbolic-ref", "HEAD", f"refs/heads/{branch}")


def head_branch(path: Path) -> str | None:
    out = git(path, "symbolic-ref", "--quiet", "HEAD", ok_codes=(0, 1)).decode().strip()
    return out.removeprefix("refs/heads/") or None


def size_bytes(path: Path) -> int:
    total = 0
    for root, _, files in os.walk(path / "objects"):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(root, f))
            except OSError:
                pass
    return total


# ---------- refs ----------


@dataclass
class Ref:
    name: str  # short name, e.g. "main" or "v1.0"
    kind: str  # "branch" | "tag"
    sha: str  # the commit it points to


def refs(path: Path) -> list[Ref]:
    fmt = "%(refname)%00%(objectname)%00%(*objectname)%00%(objecttype)%00%(*objecttype)"
    out = git(path, "for-each-ref", f"--format={fmt}", "refs/heads", "refs/tags").decode(errors="replace")
    result = []
    for line in out.splitlines():
        full, sha, peeled, otype, ptype = line.split("\0")
        target_type = ptype or otype
        if target_type != "commit":
            continue
        if full.startswith("refs/heads/"):
            result.append(Ref(full.removeprefix("refs/heads/"), "branch", sha))
        elif full.startswith("refs/tags/"):
            result.append(Ref(full.removeprefix("refs/tags/"), "tag", peeled or sha))
    return result


def is_empty(path: Path) -> bool:
    return not any(r.kind == "branch" for r in refs(path))


def branch_sha(path: Path, branch: str) -> str | None:
    out = git(path, "rev-parse", "--verify", "--quiet", "--end-of-options", f"refs/heads/{branch}^{{commit}}", ok_codes=(0, 1))
    return out.decode().strip() or None


def resolve_commit(path: Path, rev: str) -> str | None:
    if not rev or rev.startswith("-"):
        return None
    out = git(path, "rev-parse", "--verify", "--quiet", "--end-of-options", f"{rev}^{{commit}}", ok_codes=(0, 1))
    return out.decode().strip() or None


@dataclass
class Resolved:
    ref: str  # what the URL used: a branch, tag or SHA
    kind: str  # "branch" | "tag" | "commit"
    sha: str
    path: str


def resolve_spec(path: Path, spec: str, default_branch: str) -> Resolved:
    """`<ref>/<path>` as found in URLs → which ref and path. Longest matching branch/tag wins."""
    spec = spec.strip("/")
    all_refs = refs(path)
    if not spec:
        for r in all_refs:
            if r.kind == "branch" and r.name == default_branch:
                return Resolved(r.name, "branch", r.sha, "")
        raise NotFound(f"branch {default_branch} not found")
    parts = spec.split("/")
    by_name = {}
    for r in all_refs:  # branches win over tags with the same name
        if r.name not in by_name or r.kind == "branch":
            by_name[r.name] = r
    for i in range(len(parts), 0, -1):
        name = "/".join(parts[:i])
        if name in by_name:
            r = by_name[name]
            return Resolved(r.name, r.kind, r.sha, check_path("/".join(parts[i:])))
    if SHA_RE.match(parts[0]):
        sha = resolve_commit(path, parts[0])
        if sha:
            return Resolved(parts[0], "commit", sha, check_path("/".join(parts[1:])))
    raise NotFound(f"no branch, tag or commit named {parts[0]}")


# ---------- reading ----------


@dataclass
class CommitInfo:
    sha: str
    parents: list[str]
    author_name: str
    author_email: str
    authored_at: datetime
    committer_name: str
    committed_at: datetime
    subject: str
    body: str

    def out(self) -> dict:
        return {
            "sha": self.sha,
            "shortSha": self.sha[:7],
            "parents": self.parents,
            "authorName": self.author_name,
            "authorEmail": self.author_email,
            "authoredAt": self.authored_at.isoformat(),
            "committerName": self.committer_name,
            "committedAt": self.committed_at.isoformat(),
            "subject": self.subject,
            "body": self.body,
        }


_LOG_FMT = "%H%x00%P%x00%an%x00%ae%x00%at%x00%cn%x00%ct%x00%s%x00%b%x1e"


def _ts(v: str) -> datetime:
    return datetime.fromtimestamp(int(v or 0), tz=timezone.utc)


def _parse_log(out: bytes) -> list[CommitInfo]:
    commits = []
    for rec in out.decode(errors="replace").split("\x1e"):
        rec = rec.lstrip("\n")
        if not rec:
            continue
        f = rec.split("\0")
        if len(f) < 9:
            continue
        commits.append(CommitInfo(
            sha=f[0], parents=f[1].split() if f[1] else [], author_name=f[2], author_email=f[3],
            authored_at=_ts(f[4]), committer_name=f[5], committed_at=_ts(f[6]), subject=f[7], body=f[8].strip(),
        ))
    return commits


def log(path: Path, sha: str, subpath: str = "", *, skip: int = 0, limit: int = 30) -> list[CommitInfo]:
    args = ["log", f"--format={_LOG_FMT}", f"--skip={skip}", f"-n{limit}", "--end-of-options", sha, "--"]
    if subpath:
        args.append(subpath)
    return _parse_log(git(path, *args))


def commit(path: Path, sha: str) -> CommitInfo:
    out = _parse_log(git(path, "log", f"--format={_LOG_FMT}", "-n1", "--end-of-options", sha, "--"))
    if not out:
        raise NotFound("commit not found")
    return out[0]


def count_commits(path: Path, sha: str, subpath: str = "") -> int:
    args = ["rev-list", "--count", "--end-of-options", sha, "--"]
    if subpath:
        args.append(subpath)
    return int(git(path, *args).decode().strip() or 0)


def object_type(path: Path, sha: str, subpath: str) -> str | None:
    spec = f"{sha}:{subpath}" if subpath else f"{sha}^{{tree}}"
    out = git(path, "cat-file", "-t", spec, ok_codes=(0, 1, 128))
    return out.decode().strip() or None


@dataclass
class Entry:
    name: str
    path: str
    type: str  # "dir" | "file" | "submodule" | "symlink"
    mode: str
    sha: str
    size: int | None


def ls_tree(path: Path, sha: str, subpath: str) -> list[Entry]:
    treeish = f"{sha}:{subpath}" if subpath else f"{sha}^{{tree}}"
    out = git(path, "ls-tree", "-z", "-l", "--end-of-options", treeish)
    entries = []
    for rec in out.split(b"\0"):
        if not rec:
            continue
        meta, name_b = rec.split(b"\t", 1)
        mode, otype, osha, size = meta.decode().split(None, 3)
        name = name_b.decode(errors="replace")
        kind = {"tree": "dir", "commit": "submodule"}.get(otype, "symlink" if mode == "120000" else "file")
        entries.append(Entry(name, f"{subpath}/{name}" if subpath else name, kind, mode, osha, None if size.strip() == "-" else int(size)))
    entries.sort(key=lambda e: (e.type != "dir", e.name.lower()))
    return entries


def last_commits(path: Path, sha: str, subpath: str, names: list[str], max_commits: int = 3000) -> dict[str, CommitInfo]:
    """Latest commit that touched each direct child of `subpath`, from one walk of the history."""
    wanted = set(names)
    found: dict[str, CommitInfo] = {}
    prefix = f"{subpath}/" if subpath else ""
    fmt = "%x1e%H%x00%P%x00%an%x00%ae%x00%at%x00%cn%x00%ct%x00%s%x00"
    args = ["log", f"--format={fmt}", "-z", "--name-only", "--no-renames", f"-n{max_commits}", "--end-of-options", sha, "--"]
    if subpath:
        args.append(subpath)
    proc = subprocess.Popen(["git", *BASE_CONFIG, f"--git-dir={path}", *args], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=_env())
    try:
        buf = b""
        assert proc.stdout
        while wanted - found.keys():
            chunk = proc.stdout.read(65536)
            if not chunk:
                records, buf = [buf], b""
            else:
                buf += chunk
                *records, buf = buf.split(b"\x1e")
            for rec in records:
                if not rec:
                    continue
                f = rec.decode(errors="replace").split("\0")
                if len(f) < 9:
                    continue
                info = CommitInfo(f[0], f[1].split(), f[2], f[3], _ts(f[4]), f[5], _ts(f[6]), f[7], "")
                for name in f[8:]:
                    name = name.strip("\n")
                    if not name.startswith(prefix):
                        continue
                    child = name[len(prefix):].split("/", 1)[0]
                    if child in wanted and child not in found:
                        found[child] = info
            if not chunk:
                break
    finally:
        proc.kill()
        proc.wait()
    return found


def blob_size(path: Path, sha: str, subpath: str) -> int:
    return int(git(path, "cat-file", "-s", f"{sha}:{subpath}").decode().strip())


def read_blob(path: Path, sha: str, subpath: str, limit: int) -> bytes:
    """Up to `limit` bytes of a file."""
    proc = subprocess.Popen(
        ["git", *BASE_CONFIG, f"--git-dir={path}", "cat-file", "blob", f"{sha}:{subpath}"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=_env(),
    )
    try:
        assert proc.stdout
        return proc.stdout.read(limit)
    finally:
        proc.kill()
        proc.wait()


def stream_blob(path: Path, sha: str, subpath: str) -> Iterator[bytes]:
    proc = subprocess.Popen(
        ["git", *BASE_CONFIG, f"--git-dir={path}", "cat-file", "blob", f"{sha}:{subpath}"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=_env(),
    )
    try:
        assert proc.stdout
        while chunk := proc.stdout.read(256 * 1024):
            yield chunk
    finally:
        proc.kill()
        proc.wait()


def stream_archive(path: Path, sha: str, prefix: str) -> Iterator[bytes]:
    proc = subprocess.Popen(
        ["git", *BASE_CONFIG, f"--git-dir={path}", "archive", "--format=zip", f"--prefix={prefix}/", "--end-of-options", sha],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=_env(),
    )
    try:
        assert proc.stdout
        while chunk := proc.stdout.read(256 * 1024):
            yield chunk
    finally:
        proc.kill()
        proc.wait()


def is_binary(data: bytes) -> bool:
    return b"\0" in data[:8000]


# ---------- diffs ----------

MAX_DIFF_BYTES = 1_500_000
MAX_FILE_PATCH = 200_000


def diff(path: Path, sha: str, parent: str | None) -> dict:
    """Per-file patches between `parent` (or the empty tree) and `sha`."""
    base = parent or git(path, "hash-object", "-t", "tree", "--stdin", input=b"").decode().strip()
    common = ["--no-color", "--no-ext-diff", "--no-textconv", "-M", "--end-of-options", base, sha]
    numstat = git(path, "diff", "--numstat", "-z", *common).decode(errors="replace")
    stats = _parse_numstat(numstat)
    raw = git(path, "diff", "-p", "--full-index", *common)
    truncated = len(raw) > MAX_DIFF_BYTES
    text = raw[:MAX_DIFF_BYTES].decode(errors="replace")
    files = []
    chunks = re.split(r"(?m)^(?=diff --git )", text)
    for chunk in chunks:
        if not chunk.startswith("diff --git "):
            continue
        files.append(_parse_file_patch(chunk))
    # Attach numstat (it covers every file, even past the truncation point)
    by_new = {f["path"]: f for f in files}
    out_files = []
    for st in stats:
        f = by_new.get(st["path"]) or {"path": st["path"], "oldPath": st["oldPath"], "status": "modified", "patch": None, "binary": st["binary"], "tooLarge": True}
        f.update({"additions": st["additions"], "deletions": st["deletions"], "binary": st["binary"] or f.get("binary", False)})
        out_files.append(f)
    return {
        "files": out_files,
        "additions": sum(f["additions"] for f in out_files),
        "deletions": sum(f["deletions"] for f in out_files),
        "truncated": truncated,
    }


def _parse_numstat(out: str) -> list[dict]:
    # -z format: "add\tdel\tpath\0" or, for renames, "add\tdel\t\0old\0new\0"
    items = out.split("\0")
    res = []
    i = 0
    while i < len(items):
        rec = items[i]
        if not rec.strip():
            i += 1
            continue
        add, dele, p = rec.split("\t", 2)
        old = None
        if p == "":
            old, p = items[i + 1], items[i + 2]
            i += 3
        else:
            i += 1
        binary = add == "-"
        res.append({"path": p, "oldPath": old, "additions": 0 if binary else int(add), "deletions": 0 if binary else int(dele), "binary": binary})
    return res


def _parse_file_patch(chunk: str) -> dict:
    header, _, body = chunk.partition("\n@@")
    status = "modified"
    old_path = new_path = None
    binary = False
    for line in header.splitlines():
        if line.startswith("new file mode"):
            status = "added"
        elif line.startswith("deleted file mode"):
            status = "deleted"
        elif line.startswith("rename from "):
            status = "renamed"
            old_path = line[len("rename from "):]
        elif line.startswith("rename to "):
            new_path = line[len("rename to "):]
        elif line.startswith("--- ") and line != "--- /dev/null":
            old_path = old_path or _strip_prefix(line[4:])
        elif line.startswith("+++ ") and line != "+++ /dev/null":
            new_path = new_path or _strip_prefix(line[4:])
        elif line.startswith("Binary files "):
            binary = True
    if new_path is None or old_path is None:
        # No ---/+++ lines (binary or mode-only): take paths from "diff --git a/x b/y"
        m = re.match(r"diff --git a/(.*) b/(.*)$", header.splitlines()[0])
        if m:
            old_path = old_path or m.group(1)
            new_path = new_path or m.group(2)
    patch = ("@@" + body) if body else ""
    too_large = len(patch) > MAX_FILE_PATCH
    return {
        "path": new_path if status != "deleted" else old_path,
        "oldPath": old_path if status == "renamed" else None,
        "status": status,
        "binary": binary,
        "patch": None if too_large or not patch else patch,
        "tooLarge": too_large,
    }


def _strip_prefix(p: str) -> str:
    p = p.rstrip("\t")
    if p.startswith('"') and p.endswith('"'):
        p = p[1:-1]
    return p[2:] if p[:2] in ("a/", "b/") else p


# ---------- writing (browser commits) ----------


@dataclass
class Change:
    path: str
    data: bytes | None  # None = delete (a file, or everything under a folder)


def commit_changes(path: Path, *, branch: str, changes: list[Change], message: str,
                   author_name: str, author_email: str, expected_head: str | None = None) -> str:
    """Apply changes on top of `branch` as one commit and move the branch. Returns the new SHA.

    `expected_head` (when given) must match the branch's current commit, so an edit based on an
    old version fails instead of silently overwriting someone else's push.
    """
    parent = branch_sha(path, branch)
    if expected_head and parent != expected_head:
        raise Conflict("this branch changed since you opened the file; reload and try again")
    max_bytes = get_settings().repo_max_file_mb * 1024 * 1024
    with tempfile.TemporaryDirectory(prefix="gg-index-") as tmp:
        env = {"GIT_INDEX_FILE": os.path.join(tmp, "index")}
        if parent:
            git(path, "read-tree", "--end-of-options", parent, env=env)
        lines: list[bytes] = []
        for ch in changes:
            p = check_path(ch.path, allow_empty=False)
            if ch.data is None:
                existing = git(path, "ls-files", "-z", "--", p, f"{p}/", env=env).split(b"\0")
                existing = [e for e in existing if e]
                if not existing:
                    raise NotFound(f"{p} doesn't exist on {branch}")
                lines += [b"0 " + ZERO.encode() + b"\t" + e + b"\0" for e in existing]
            else:
                if len(ch.data) > max_bytes:
                    raise Invalid(f"{p} is larger than {get_settings().repo_max_file_mb} MB")
                blob = git(path, "hash-object", "-w", "--stdin", input=ch.data).decode().strip()
                lines.append(f"100644 {blob}\t".encode() + p.encode() + b"\0")
        try:
            git(path, "update-index", "-z", "--index-info", input=b"".join(lines), env=env)
        except GitError as e:
            raise Invalid("a file and a folder can't share the same path") from e
        tree = git(path, "write-tree", env=env).decode().strip()
    if parent and git(path, "rev-parse", "--verify", "--end-of-options", f"{parent}^{{tree}}").decode().strip() == tree:
        raise Invalid("nothing changed")
    stamp = f"{int(datetime.now(timezone.utc).timestamp())} +0000"
    ident = {
        "GIT_AUTHOR_NAME": author_name, "GIT_AUTHOR_EMAIL": author_email, "GIT_AUTHOR_DATE": stamp,
        "GIT_COMMITTER_NAME": author_name, "GIT_COMMITTER_EMAIL": author_email, "GIT_COMMITTER_DATE": stamp,
    }
    args = ["commit-tree", tree]
    if parent:
        args += ["-p", parent]
    new = git(path, *args, input=(message.strip() + "\n").encode(), env=ident).decode().strip()
    try:
        git(path, "update-ref", f"refs/heads/{branch}", new, parent or ZERO)
    except GitError as e:
        raise Conflict("the branch moved while saving; reload and try again") from e
    return new


# ---------- smart HTTP: the pre-receive hook ----------

HOOK = '''#!{python} -I
"""Checks every push before refs move: allowed ref names and file size."""
import os, subprocess, sys

ZERO = "0" * 40
limit = int(os.environ.get("GG_MAX_FILE_BYTES", "52428800"))
limit_mb = limit // (1024 * 1024)
bad = []
for line in sys.stdin:
    old, new, ref = line.split()
    if not (ref.startswith("refs/heads/") or ref.startswith("refs/tags/")):
        bad.append(f"{{ref}}: only branches and tags can be pushed")
        continue
    if new == ZERO:
        continue
    revs = subprocess.run(["git", "rev-list", "--objects", new, "--not", "--all"], capture_output=True, check=True).stdout
    check = subprocess.run(
        ["git", "cat-file", "--batch-check=%(objecttype) %(objectsize) %(rest)"],
        input=revs, capture_output=True, check=True,
    ).stdout.decode(errors="replace")
    for row in check.splitlines():
        kind, size, *rest = row.split(" ", 2)
        if kind == "blob" and int(size) > limit:
            name = rest[0] if rest else "?"
            bad.append(f"{{name}} is {{int(size) / 1048576:.1f}} MB; files over {{limit_mb}} MB aren't accepted yet (large-file support is coming)")
if bad:
    print("Gradient Garage refused this push:", file=sys.stderr)
    for b in bad[:20]:
        print("  - " + b, file=sys.stderr)
    sys.exit(1)
'''


def hooks_dir() -> Path:
    """Folder with our server hooks, written on first use (pointed to with core.hooksPath)."""
    d = repos_root() / ".hooks"
    d.mkdir(exist_ok=True)
    hook = d / "pre-receive"
    content = HOOK.format(python=sys.executable)
    if not hook.exists() or hook.read_text() != content:
        hook.write_text(content)
        hook.chmod(0o755)
    return d


def service_command(path: Path, service: str, *, advertise: bool) -> tuple[list[str], dict[str, str]]:
    """argv + env for `git upload-pack` / `git receive-pack` in stateless (HTTP) mode."""
    s = get_settings()
    config = list(BASE_CONFIG)
    env = {}
    if service == "receive-pack":
        # Swap the /dev/null hooksPath for ours
        values = [v for v in BASE_CONFIG[1::2] if not v.startswith("core.hooksPath=")]
        config = [x for v in values for x in ("-c", v)]
        config +=["-c", f"core.hooksPath={hooks_dir()}", "-c", f"receive.maxInputSize={s.repo_max_push_mb * 1024 * 1024}"]
        env["GG_MAX_FILE_BYTES"] = str(s.repo_max_file_mb * 1024 * 1024)
    cmd = ["git", *config, service, "--stateless-rpc"]
    if advertise:
        cmd.append("--advertise-refs")
    cmd.append(str(path))
    return cmd, _env(env)
