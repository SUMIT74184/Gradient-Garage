"""Git repositories that members host, their stars, and the access tokens git uses to sign in."""

import enum
import uuid
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Enum, ForeignKey, Index, Integer, LargeBinary, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, backref, mapped_column, relationship

from app.models.base import Base, TimestampMixin, new_uuid, str_enum_values
from app.models.content import ContentItem
from app.models.user import User


class RepoKind(str, enum.Enum):
    model = "model"
    dataset = "dataset"
    code = "code"


class Visibility(str, enum.Enum):
    public = "public"
    private = "private"


class TokenScope(str, enum.Enum):
    read = "read"
    write = "write"


class Repository(TimestampMixin, Base):
    """A bare git repo on disk at REPOS_DIR/<id>.git. Names are only labels, so renames never move files."""

    __tablename__ = "repositories"
    __table_args__ = (
        Index("ix_repositories_visibility_pushed", "visibility", "pushed_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_uuid)
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    kind: Mapped[RepoKind] = mapped_column(Enum(RepoKind, name="repo_kind", values_callable=str_enum_values), default=RepoKind.code)
    description: Mapped[str] = mapped_column(Text, default="")
    visibility: Mapped[Visibility] = mapped_column(
        Enum(Visibility, name="repo_visibility", values_callable=str_enum_values), default=Visibility.public
    )
    default_branch: Mapped[str] = mapped_column(String(200), default="main")
    size_bytes: Mapped[int] = mapped_column(BigInteger, default=0)
    stars_count: Mapped[int] = mapped_column(Integer, default=0)
    pushed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Set by the team: the catalog item this repo holds the files for
    content_item_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("content_items.id", ondelete="SET NULL"), unique=True
    )
    # Set when the repo was imported: the source's web URL (never with credentials)
    source_url: Mapped[str | None] = mapped_column(String(500))
    imported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    owner: Mapped[User] = relationship(lazy="joined")
    # item.linked_repo: the repo holding a catalog item's files (shown as "Browse files")
    content_item: Mapped[ContentItem | None] = relationship(backref=backref("linked_repo", uselist=False, lazy="selectin"))


# One name per owner, ignoring case (GitHub-style)
Index("uq_repositories_owner_name", Repository.owner_id, func.lower(Repository.name), unique=True)


class RepoStar(Base):
    __tablename__ = "repo_stars"

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    repo_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("repositories.id", ondelete="CASCADE"), primary_key=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AccessToken(Base):
    """Personal access token for git over HTTPS. Only the SHA-256 is stored."""

    __tablename__ = "access_tokens"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    # First characters, so people can tell their tokens apart
    prefix: Mapped[str] = mapped_column(String(16))
    scope: Mapped[TokenScope] = mapped_column(Enum(TokenScope, name="token_scope", values_callable=str_enum_values))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    note: Mapped[str] = mapped_column(Text, default="")


class ImportStatus(str, enum.Enum):
    queued = "queued"
    running = "running"
    done = "done"
    failed = "failed"
    canceled = "canceled"


ACTIVE_IMPORT = (ImportStatus.queued, ImportStatus.running)


class RepoImport(Base):
    """One attempt to copy a repo from GitHub / GitLab / Hugging Face. The repo row is created only on success."""

    __tablename__ = "repo_imports"
    __table_args__ = (Index("ix_repo_imports_status_created", "status", "created_at"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    repo_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("repositories.id", ondelete="SET NULL"))
    # github | gitlab | huggingface | git (an extra host)
    provider: Mapped[str] = mapped_column(String(20))
    # Canonical URLs built by us; never contain credentials
    source_url: Mapped[str] = mapped_column(String(500))
    clone_url: Mapped[str] = mapped_column(String(500))
    source_name: Mapped[str] = mapped_column(String(300))
    target_name: Mapped[str] = mapped_column(String(100))
    kind: Mapped[RepoKind] = mapped_column(Enum(RepoKind, name="repo_kind", values_callable=str_enum_values, create_type=False))
    visibility: Mapped[Visibility] = mapped_column(
        Enum(Visibility, name="repo_visibility", values_callable=str_enum_values, create_type=False)
    )
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[ImportStatus] = mapped_column(
        Enum(ImportStatus, name="import_status", values_callable=str_enum_values), default=ImportStatus.queued
    )
    # preflight | fetching | checking | finishing
    phase: Mapped[str] = mapped_column(String(20), default="")
    bytes_received: Mapped[int] = mapped_column(BigInteger, default=0)
    error: Mapped[str] = mapped_column(Text, default="")
    warnings: Mapped[list] = mapped_column(JSONB, default=list)
    # "" (public source), "token" (pasted) or "connection" (the member's connected account)
    auth: Mapped[str] = mapped_column(String(20), default="", server_default="")
    # Access token for a private source, AES-GCM encrypted and bound to this row; cleared as soon as the job ends
    token_enc: Mapped[bytes | None] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Updated every few seconds while running, so a crashed server's jobs can be recovered
    heartbeat_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # Loaded separately: jobs are locked with FOR UPDATE, which can't apply to an outer join
    user: Mapped[User] = relationship()


class ProviderConnection(Base):
    """A member's connected GitHub / GitLab account, read-only, used to list and import their repos.

    Separate from OAuthAccount (sign-in): a connection never signs anyone in. Tokens are AES-GCM encrypted."""

    __tablename__ = "provider_connections"
    __table_args__ = (UniqueConstraint("user_id", "host", name="uq_provider_connections_user_host"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_uuid)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # github | gitlab
    provider: Mapped[str] = mapped_column(String(20))
    # github.com, gitlab.com or a self-hosted GitLab host
    host: Mapped[str] = mapped_column(String(255))
    provider_user_id: Mapped[str] = mapped_column(String(64))
    login: Mapped[str] = mapped_column(String(255))
    scopes: Mapped[str] = mapped_column(String(500), default="")
    access_token_enc: Mapped[bytes] = mapped_column(LargeBinary)
    refresh_token_enc: Mapped[bytes | None] = mapped_column(LargeBinary)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    refresh_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
