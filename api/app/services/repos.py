"""Repositories: names, permissions, create/update/delete, Explore, stars, browser commits,
usernames and git access tokens."""

import re
import uuid
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlparse

from sqlalchemy import delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.config import get_settings
from app.errors import Conflict, Forbidden, Invalid, NotFound
from app.models import (
    TEAM_ROLES,
    AccessToken,
    ContentItem,
    RepoKind,
    RepoStar,
    Repository,
    Role,
    Status,
    TokenScope,
    User,
    Visibility,
)
from app.services import git
from app.services.auth import hash_token, new_token, now
from app.services.history import audit

USERNAME_RE = re.compile(r"^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$")
REPO_RE = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")

# Top-level website paths (and a few names worth keeping) that can't be usernames
RESERVED = {
    "about", "account", "accounts", "admin", "api", "assets", "auth", "blog", "dashboard", "datasets", "docs",
    "explore", "favicon.ico", "forgot-password", "git", "help", "home", "login", "logout", "media", "models",
    "new", "notifications", "org", "orgs", "organizations", "people", "pricing", "privacy", "repos", "reset", "robots.txt",
    "root", "search", "security", "settings", "signin", "signup", "sitemap.xml", "spaces", "static", "status",
    "support", "system", "team", "terms", "tokens", "user", "users", "verify", "www", "_next",
    # Item pages (web/src/lib/itemRoutes.ts) and /compare
    "checkpoints", "playground", "corpus", "toolkit", "compare",
    # The Lab, README badges and share images
    "lab", "badge", "og",
}

SORTS = {
    "updated": (Repository.pushed_at.desc().nulls_last(), Repository.updated_at.desc()),
    "stars": (Repository.stars_count.desc(), Repository.pushed_at.desc().nulls_last()),
    "new": (Repository.created_at.desc(),),
    "name": (func.lower(Repository.name).asc(),),
}


# ---------- usernames ----------


def check_username(name: str) -> str:
    name = name.strip().lower()
    if not USERNAME_RE.match(name):
        raise Invalid(
            "usernames use a–z, 0–9 and single hyphens (not at the start or end), up to 39 characters",
            errors=[{"loc": ["username"], "msg": "Use a–z, 0–9 and single hyphens, up to 39 characters"}],
        )
    if name in RESERVED:
        raise Invalid(f"{name} is reserved", errors=[{"loc": ["username"], "msg": "This name is reserved"}])
    return name


def set_username(db: Session, user: User, name: str) -> User:
    name = check_username(name)
    if user.username == name:
        return user
    if user.username and db.scalar(select(func.count()).where(Repository.owner_id == user.id)):
        # Renames would break every clone URL and link; keep it simple for now
        raise Conflict("you can't change your username while you own repositories")
    if db.scalar(select(User).where(User.username == name, User.id != user.id)):
        raise Conflict("that username is taken", errors=[{"loc": ["username"], "msg": "Already taken"}])
    old = user.username
    user.username = name
    audit(db, actor=user, action="user.username", entity_type="user", entity_id=str(user.id), entity_label=user.email, changes={"username": [old, name]})
    return user


def user_by_username(db: Session, username: str) -> User:
    user = db.scalar(select(User).where(User.username == username.lower()))
    if user is None or not user.is_active:
        raise NotFound("user not found")
    return user


# ---------- permissions ----------


def is_team(user: User | None) -> bool:
    return bool(user and user.role in TEAM_ROLES)


def can_read(user: User | None, repo: Repository) -> bool:
    if repo.visibility is Visibility.public:
        return True
    return bool(user and (user.id == repo.owner_id or is_team(user)))


def can_write(user: User | None, repo: Repository) -> bool:
    return bool(user and user.is_active and user.id == repo.owner_id)


def can_delete(user: User | None, repo: Repository) -> bool:
    return can_write(user, repo) or bool(user and user.role is Role.owner)


# ---------- lookups & output ----------


def check_repo_name(name: str) -> str:
    name = name.strip()
    if not REPO_RE.match(name) or name.startswith(".") or name.lower().endswith(".git"):
        raise Invalid(
            "repository names use letters, digits, '-', '_' and '.', up to 100 characters, and can't start with '.' or end with '.git'",
            errors=[{"loc": ["name"], "msg": "Letters, digits, - _ . (not starting with . or ending with .git)"}],
        )
    return name


def find(db: Session, owner: str, name: str) -> Repository | None:
    return db.scalar(
        select(Repository)
        .join(User, User.id == Repository.owner_id)
        .where(User.username == owner.lower(), func.lower(Repository.name) == name.lower(), User.is_active.is_(True))
    )


def get_readable(db: Session, owner: str, name: str, user: User | None) -> Repository:
    repo = find(db, owner, name)
    # Private repos look the same as missing ones to people who can't see them
    if repo is None or not can_read(user, repo):
        raise NotFound("repository not found")
    return repo


def get_writable(db: Session, owner: str, name: str, user: User) -> Repository:
    repo = get_readable(db, owner, name, user)
    if not can_write(user, repo):
        raise Forbidden("only the owner can change this repository")
    return repo


def path_of(repo: Repository) -> Path:
    return git.repo_dir(repo.id)


def owner_out(u: User) -> dict:
    return {"username": u.username, "name": u.name, "avatarUrl": u.avatar_url}


def repo_out(repo: Repository, db: Session | None = None, viewer: User | None = None) -> dict:
    out = {
        "id": str(repo.id),
        "owner": owner_out(repo.owner),
        "name": repo.name,
        "fullName": f"{repo.owner.username}/{repo.name}",
        "kind": repo.kind.value,
        "description": repo.description,
        "visibility": repo.visibility.value,
        "defaultBranch": repo.default_branch,
        "sizeBytes": repo.size_bytes,
        "stars": repo.stars_count,
        "pushedAt": repo.pushed_at.isoformat() if repo.pushed_at else None,
        "createdAt": repo.created_at.isoformat() if repo.created_at else None,
        "updatedAt": repo.updated_at.isoformat() if repo.updated_at else None,
        "catalog": None,
        "source": {"url": repo.source_url, "importedAt": repo.imported_at.isoformat() if repo.imported_at else None} if repo.source_url else None,
    }
    if db is not None and repo.content_item_id:
        item = db.get(ContentItem, repo.content_item_id)
        if item is not None and item.status is Status.published:
            out["catalog"] = {"type": item.type.value, "id": item.slug, "name": item.name}
    if db is not None and viewer is not None:
        out["viewer"] = {
            "canWrite": can_write(viewer, repo),
            "canDelete": can_delete(viewer, repo),
            "starred": bool(db.scalar(select(func.count()).where(RepoStar.user_id == viewer.id, RepoStar.repo_id == repo.id))),
        }
    elif db is not None:
        out["viewer"] = {"canWrite": False, "canDelete": False, "starred": False}
    return out


# ---------- create / update / delete ----------


def noreply_email(user: User) -> str:
    """Commit email for browser edits, so real addresses never land in public history."""
    host = urlparse(get_settings().app_url).hostname or "localhost"
    return f"{user.username}@users.noreply.{host}"


def create(db: Session, user: User, *, name: str, kind: RepoKind, description: str, visibility: Visibility, readme: bool) -> Repository:
    if not user.username:
        raise Invalid("choose a username first", errors=[{"loc": ["username"], "msg": "Choose a username first"}])
    name = check_repo_name(name)
    limit = get_settings().repo_max_per_user
    if (db.scalar(select(func.count()).where(Repository.owner_id == user.id)) or 0) >= limit:
        raise Conflict(f"you've reached the limit of {limit} repositories")
    if find(db, user.username, name):
        raise Conflict(f"you already have a repository named {name}", errors=[{"loc": ["name"], "msg": "You already have one with this name"}])
    repo = Repository(owner_id=user.id, name=name, kind=kind, description=description.strip()[:2000], visibility=visibility, default_branch="main")
    db.add(repo)
    db.flush()
    db.refresh(repo)
    path = path_of(repo)
    try:
        git.init(path, repo.default_branch)
        if readme:
            body = f"# {name}\n\n{repo.description}\n" if repo.description else f"# {name}\n"
            git.commit_changes(
                path, branch=repo.default_branch, changes=[git.Change("README.md", body.encode())],
                message="Initial commit", author_name=user.name or user.username, author_email=noreply_email(user),
            )
            refresh_after_push(repo)
    except Exception:
        git.remove(path)
        raise
    audit(db, actor=user, action="repo.create", entity_type="repo", entity_id=str(repo.id), entity_label=f"{user.username}/{name}",
          changes={"visibility": visibility.value, "kind": kind.value})
    return repo


def update(db: Session, repo: Repository, user: User, *, name: str | None = None, description: str | None = None,
           kind: RepoKind | None = None, visibility: Visibility | None = None, default_branch: str | None = None) -> Repository:
    changes: dict[str, list] = {}
    if name is not None and name != repo.name:
        name = check_repo_name(name)
        other = find(db, repo.owner.username, name)
        if other is not None and other.id != repo.id:
            raise Conflict(f"you already have a repository named {name}", errors=[{"loc": ["name"], "msg": "You already have one with this name"}])
        changes["name"] = [repo.name, name]
        repo.name = name
    if description is not None and description.strip() != repo.description:
        changes["description"] = [repo.description, description.strip()[:2000]]
        repo.description = description.strip()[:2000]
    if kind is not None and kind is not repo.kind:
        changes["kind"] = [repo.kind.value, kind.value]
        repo.kind = kind
    if visibility is not None and visibility is not repo.visibility:
        changes["visibility"] = [repo.visibility.value, visibility.value]
        repo.visibility = visibility
    if default_branch is not None and default_branch != repo.default_branch:
        branch = git.check_branch(default_branch)
        if not git.branch_sha(path_of(repo), branch):
            raise Invalid(f"branch {branch} doesn't exist", errors=[{"loc": ["defaultBranch"], "msg": "No such branch"}])
        git.set_head(path_of(repo), branch)
        changes["defaultBranch"] = [repo.default_branch, branch]
        repo.default_branch = branch
    if changes:
        repo.updated_at = now()
        audit(db, actor=user, action="repo.update", entity_type="repo", entity_id=str(repo.id), entity_label=f"{repo.owner.username}/{repo.name}", changes=changes)
    return repo


def delete_repo(db: Session, repo: Repository, user: User) -> Path:
    """Removes the row; the caller deletes the returned folder after committing."""
    if not can_delete(user, repo):
        raise Forbidden("only the owner can delete this repository")
    path = path_of(repo)
    audit(db, actor=user, action="repo.delete", entity_type="repo", entity_id=str(repo.id), entity_label=f"{repo.owner.username}/{repo.name}")
    db.delete(repo)
    return path


def refresh_after_push(repo: Repository) -> None:
    """Size, last push time, and a working default branch after anything wrote to the repo."""
    path = path_of(repo)
    repo.size_bytes = git.size_bytes(path)
    repo.pushed_at = now()
    branches = [r.name for r in git.refs(path) if r.kind == "branch"]
    if branches and repo.default_branch not in branches:
        # e.g. someone pushed only "master" to a repo created with "main"
        pick = next((b for b in ("main", "master") if b in branches), sorted(branches)[0])
        git.set_head(path, pick)
        repo.default_branch = pick


# ---------- explore ----------


def explore(db: Session, *, q: str = "", kind: RepoKind | None = None, sort: str = "updated", page: int = 1, page_size: int = 30,
            owner: User | None = None, include_private: bool = False) -> dict:
    stmt = select(Repository).join(User, User.id == Repository.owner_id).where(User.is_active.is_(True))
    if not include_private:
        stmt = stmt.where(Repository.visibility == Visibility.public)
    if owner is not None:
        stmt = stmt.where(Repository.owner_id == owner.id)
    if kind is not None:
        stmt = stmt.where(Repository.kind == kind)
    if q.strip():
        escaped = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        like = f"%{escaped}%"
        stmt = stmt.where(or_(Repository.name.ilike(like), Repository.description.ilike(like), User.username.ilike(like)))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    page = max(page, 1)
    rows = db.scalars(stmt.order_by(*SORTS.get(sort, SORTS["updated"])).offset((page - 1) * page_size).limit(page_size))
    return {"items": [repo_out(r, db) for r in rows], "total": total, "page": page, "pageSize": page_size}


# ---------- stars ----------


def set_star(db: Session, repo: Repository, user: User, starred: bool) -> int:
    if starred:
        res = db.execute(insert(RepoStar).values(user_id=user.id, repo_id=repo.id).on_conflict_do_nothing())
    else:
        res = db.execute(delete(RepoStar).where(RepoStar.user_id == user.id, RepoStar.repo_id == repo.id))
    if res.rowcount:
        repo.stars_count = db.scalar(select(func.count()).where(RepoStar.repo_id == repo.id)) or 0
    return repo.stars_count


def starred_by(db: Session, user: User) -> list[dict]:
    rows = db.scalars(
        select(Repository).join(RepoStar, RepoStar.repo_id == Repository.id).where(RepoStar.user_id == user.id).order_by(RepoStar.created_at.desc())
    )
    return [repo_out(r, db) for r in rows if can_read(user, r)]


# ---------- browser commits ----------


def _branch_for_write(repo: Repository, branch: str | None) -> str:
    branch = git.check_branch(branch or repo.default_branch)
    path = path_of(repo)
    if not git.branch_sha(path, branch) and not (git.is_empty(path) and branch == repo.default_branch):
        raise NotFound(f"branch {branch} not found")
    return branch


def commit_files(db: Session, repo: Repository, user: User, *, branch: str | None, changes: list[git.Change], message: str,
                 expected_head: str | None = None, action: str = "repo.commit") -> str:
    if not changes:
        raise Invalid("nothing to commit")
    branch = _branch_for_write(repo, branch)
    sha = git.commit_changes(
        path_of(repo), branch=branch, changes=changes, message=message.strip() or "Update files",
        author_name=user.name or user.username or "user", author_email=noreply_email(user), expected_head=expected_head,
    )
    refresh_after_push(repo)
    audit(db, actor=user, action=action, entity_type="repo", entity_id=str(repo.id), entity_label=f"{repo.owner.username}/{repo.name}",
          changes={"branch": branch, "commit": sha, "files": [c.path for c in changes][:50]})
    return sha


# ---------- access tokens ----------

TOKEN_PREFIX = "gg_"


def token_out(t: AccessToken) -> dict:
    return {
        "id": str(t.id),
        "name": t.name,
        "prefix": t.prefix,
        "scope": t.scope.value,
        "createdAt": t.created_at.isoformat() if t.created_at else None,
        "lastUsedAt": t.last_used_at.isoformat() if t.last_used_at else None,
        "expiresAt": t.expires_at.isoformat() if t.expires_at else None,
    }


def list_tokens(db: Session, user: User) -> list[dict]:
    rows = db.scalars(select(AccessToken).where(AccessToken.user_id == user.id).order_by(AccessToken.created_at.desc()))
    return [token_out(t) for t in rows]


def create_token(db: Session, user: User, *, name: str, scope: TokenScope, days: int | None) -> tuple[str, AccessToken]:
    name = name.strip()
    if not name:
        raise Invalid("give the token a name", errors=[{"loc": ["name"], "msg": "Required"}])
    if (db.scalar(select(func.count()).where(AccessToken.user_id == user.id)) or 0) >= 50:
        raise Conflict("you have 50 tokens already; revoke some first")
    raw, _ = new_token()
    token = TOKEN_PREFIX + raw
    t = AccessToken(
        user_id=user.id, name=name[:100], token_hash=hash_token(token), prefix=token[:10], scope=scope,
        expires_at=now() + timedelta(days=days) if days else None,
    )
    db.add(t)
    db.flush()
    audit(db, actor=user, action="token.create", entity_type="user", entity_id=str(user.id), entity_label=user.email, changes={"name": name, "scope": scope.value})
    return token, t


def revoke_token(db: Session, user: User, token_id: uuid.UUID) -> None:
    t = db.get(AccessToken, token_id)
    if t is None or t.user_id != user.id:
        raise NotFound("token not found")
    db.delete(t)
    audit(db, actor=user, action="token.revoke", entity_type="user", entity_id=str(user.id), entity_label=user.email, changes={"name": t.name})


def user_for_access_token(db: Session, token: str) -> tuple[User, TokenScope] | None:
    if not token.startswith(TOKEN_PREFIX):
        return None
    t = db.scalar(select(AccessToken).where(AccessToken.token_hash == hash_token(token)))
    if t is None or (t.expires_at and t.expires_at <= now()):
        return None
    user = db.get(User, t.user_id)
    if user is None or not user.is_active:
        return None
    if t.last_used_at is None or now() - t.last_used_at > timedelta(minutes=5):
        t.last_used_at = now()
        db.commit()
    return user, t.scope


# ---------- catalog link (team) ----------


def link_catalog(db: Session, item: ContentItem, full_name: str | None, actor: User) -> Repository | None:
    current = db.scalar(select(Repository).where(Repository.content_item_id == item.id))
    target = None
    if full_name:
        owner, _, name = full_name.strip().strip("/").partition("/")
        target = find(db, owner, name)
        if target is None:
            raise NotFound(f"no repository {full_name}", errors=[{"loc": ["repo"], "msg": "No such repository"}])
        if target.visibility is not Visibility.public:
            raise Invalid("only public repositories can be linked to the catalog", errors=[{"loc": ["repo"], "msg": "Must be public"}])
    if current is not None and (target is None or current.id != target.id):
        current.content_item_id = None
        db.flush()
    if target is not None:
        target.content_item_id = item.id
    audit(db, actor=actor, action="content.link_repo", entity_type="content", entity_id=str(item.id), entity_label=item.name,
          changes={"repo": [f"{current.owner.username}/{current.name}" if current else None, full_name or None]})
    return target
