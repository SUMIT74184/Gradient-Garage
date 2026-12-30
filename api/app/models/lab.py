"""The Lab: live training runs, visitors' guesses, community re-runs of scores, and blind base-vs-fine-tune votes."""

import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, new_uuid
from app.models.content import ContentItem
from app.models.user import User


class TrainingRun(TimestampMixin, Base):
    """One training run, streamed by clients/gg_live.py or imported from its .jsonl log."""

    __tablename__ = "training_runs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_uuid)
    slug: Mapped[str] = mapped_column(String(100), unique=True)
    owner_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    # Public id of the checkpoint this run trains, if it's in the catalog
    model_slug: Mapped[str | None] = mapped_column(String(200))
    hardware: Mapped[str] = mapped_column(String(200), default="")
    config: Mapped[dict] = mapped_column(JSONB, default=dict)
    total_steps: Mapped[int | None] = mapped_column(Integer)
    last_step: Mapped[int] = mapped_column(Integer, default=0)
    # The final score visitors guess, e.g. "WER"
    metric_name: Mapped[str] = mapped_column(String(100))
    metric_unit: Mapped[str] = mapped_column(String(20), default="")
    lower_is_better: Mapped[bool] = mapped_column(Boolean, default=False)
    final_score: Mapped[float | None] = mapped_column(Float)
    # scheduled | live | finished | failed | stopped
    status: Mapped[str] = mapped_column(String(20), default="live", index=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RunPoint(Base):
    __tablename__ = "run_points"
    __table_args__ = (Index("ix_run_points_run_id_id", "run_id", "id"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    run_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("training_runs.id", ondelete="CASCADE"))
    step: Mapped[int] = mapped_column(Integer)
    metrics: Mapped[dict] = mapped_column(JSONB)
    # {"cpu": 41.0, "gpu": [97], "gpuMemory": [61.2]}, in percent
    system: Mapped[dict | None] = mapped_column(JSONB)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class RunNote(Base):
    """What worked and what didn't, written during a run. Failed notes feed the public failure log."""

    __tablename__ = "run_notes"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    run_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("training_runs.id", ondelete="CASCADE"), index=True)
    step: Mapped[int | None] = mapped_column(Integer)
    # worked | failed | note
    kind: Mapped[str] = mapped_column(String(10), default="note")
    text: Mapped[str] = mapped_column(Text)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class RunGuess(Base):
    """One visitor's guess at a run's final score. `visitor` is a hash of a random cookie."""

    __tablename__ = "run_guesses"

    run_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("training_runs.id", ondelete="CASCADE"), primary_key=True)
    visitor: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    value: Mapped[float] = mapped_column(Float)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped[User | None] = relationship(lazy="joined")


class Reproduction(TimestampMixin, Base):
    """Someone re-ran a published score. Shown publicly once the team accepts it."""

    __tablename__ = "reproductions"
    __table_args__ = (UniqueConstraint("content_id", "benchmark", "user_id", name="uq_reproductions_item_benchmark_user"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_uuid)
    content_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("content_items.id", ondelete="CASCADE"), index=True)
    # Matched by name: benchmark rows are replaced whenever a model is edited
    benchmark: Mapped[str] = mapped_column(String(100))
    published_score: Mapped[float] = mapped_column(Float)
    score: Mapped[float] = mapped_column(Float)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    hardware: Mapped[str] = mapped_column(String(200), default="")
    outputs_url: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str] = mapped_column(Text, default="")
    # pending | accepted | rejected
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    reviewed_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(foreign_keys=[user_id], lazy="joined")
    item: Mapped[ContentItem] = relationship(lazy="joined")


class BlindPair(TimestampMixin, Base):
    """The same prompt answered by a base model and its fine-tune. Outputs are generated ahead of time."""

    __tablename__ = "blind_pairs"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_uuid)
    base_slug: Mapped[str] = mapped_column(String(200))
    tuned_slug: Mapped[str] = mapped_column(String(200), index=True)
    question: Mapped[str] = mapped_column(String(300))
    prompt: Mapped[str] = mapped_column(Text)
    base_output: Mapped[str] = mapped_column(Text)
    tuned_output: Mapped[str] = mapped_column(Text)
    position: Mapped[int] = mapped_column(Integer, default=0)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class BlindVote(Base):
    __tablename__ = "blind_votes"

    pair_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("blind_pairs.id", ondelete="CASCADE"), primary_key=True)
    visitor: Mapped[str] = mapped_column(String(64), primary_key=True)
    # base | tuned | tie
    choice: Mapped[str] = mapped_column(String(10))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
