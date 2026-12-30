"""the Lab: live training runs, guesses, re-run scores and blind votes

Revision ID: f3a9c1d27b64
Revises: e7b2c4a91f30
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "f3a9c1d27b64"
down_revision = "e7b2c4a91f30"
branch_labels = None
depends_on = None

NOW = sa.text("now()")


def _when(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable, server_default=None if nullable else NOW)


def upgrade() -> None:
    op.create_table(
        "training_runs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("slug", sa.String(100), nullable=False),
        sa.Column("owner_id", sa.Uuid(), nullable=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("model_slug", sa.String(200), nullable=True),
        sa.Column("hardware", sa.String(200), nullable=False),
        sa.Column("config", postgresql.JSONB(), nullable=False),
        sa.Column("total_steps", sa.Integer(), nullable=True),
        sa.Column("last_step", sa.Integer(), nullable=False),
        sa.Column("metric_name", sa.String(100), nullable=False),
        sa.Column("metric_unit", sa.String(20), nullable=False),
        sa.Column("lower_is_better", sa.Boolean(), nullable=False),
        sa.Column("final_score", sa.Float(), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        _when("started_at", True), _when("last_seen_at", True), _when("finished_at", True), _when("created_at"), _when("updated_at"),
        sa.ForeignKeyConstraint(["owner_id"], ["users.id"], name=op.f("fk_training_runs_owner_id_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_training_runs")),
        sa.UniqueConstraint("slug", name=op.f("uq_training_runs_slug")),
    )
    op.create_index(op.f("ix_training_runs_owner_id"), "training_runs", ["owner_id"])
    op.create_index(op.f("ix_training_runs_status"), "training_runs", ["status"])
    op.create_table(
        "run_points",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("step", sa.Integer(), nullable=False),
        sa.Column("metrics", postgresql.JSONB(), nullable=False),
        sa.Column("system", postgresql.JSONB(), nullable=True),
        _when("at"),
        sa.ForeignKeyConstraint(["run_id"], ["training_runs.id"], name=op.f("fk_run_points_run_id_training_runs"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_run_points")),
    )
    op.create_index("ix_run_points_run_id_id", "run_points", ["run_id", "id"])
    op.create_table(
        "run_notes",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("step", sa.Integer(), nullable=True),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        _when("at"),
        sa.ForeignKeyConstraint(["run_id"], ["training_runs.id"], name=op.f("fk_run_notes_run_id_training_runs"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_run_notes")),
    )
    op.create_index(op.f("ix_run_notes_run_id"), "run_notes", ["run_id"])
    op.create_table(
        "run_guesses",
        sa.Column("run_id", sa.Uuid(), nullable=False),
        sa.Column("visitor", sa.String(64), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("value", sa.Float(), nullable=False),
        _when("at"),
        sa.ForeignKeyConstraint(["run_id"], ["training_runs.id"], name=op.f("fk_run_guesses_run_id_training_runs"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_run_guesses_user_id_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("run_id", "visitor", name=op.f("pk_run_guesses")),
    )
    op.create_table(
        "reproductions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("content_id", sa.Uuid(), nullable=False),
        sa.Column("benchmark", sa.String(100), nullable=False),
        sa.Column("published_score", sa.Float(), nullable=False),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("hardware", sa.String(200), nullable=False),
        sa.Column("outputs_url", sa.Text(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("reviewed_by_id", sa.Uuid(), nullable=True),
        _when("reviewed_at", True), _when("created_at"), _when("updated_at"),
        sa.ForeignKeyConstraint(["content_id"], ["content_items.id"], name=op.f("fk_reproductions_content_id_content_items"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"], name=op.f("fk_reproductions_reviewed_by_id_users"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_reproductions_user_id_users"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reproductions")),
        sa.UniqueConstraint("content_id", "benchmark", "user_id", name="uq_reproductions_item_benchmark_user"),
    )
    for col in ("content_id", "user_id", "status"):
        op.create_index(op.f(f"ix_reproductions_{col}"), "reproductions", [col])
    op.create_table(
        "blind_pairs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("base_slug", sa.String(200), nullable=False),
        sa.Column("tuned_slug", sa.String(200), nullable=False),
        sa.Column("question", sa.String(300), nullable=False),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("base_output", sa.Text(), nullable=False),
        sa.Column("tuned_output", sa.Text(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        _when("created_at"), _when("updated_at"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_blind_pairs")),
    )
    op.create_index(op.f("ix_blind_pairs_tuned_slug"), "blind_pairs", ["tuned_slug"])
    op.create_table(
        "blind_votes",
        sa.Column("pair_id", sa.Uuid(), nullable=False),
        sa.Column("visitor", sa.String(64), nullable=False),
        sa.Column("choice", sa.String(10), nullable=False),
        _when("at"),
        sa.ForeignKeyConstraint(["pair_id"], ["blind_pairs.id"], name=op.f("fk_blind_votes_pair_id_blind_pairs"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("pair_id", "visitor", name=op.f("pk_blind_votes")),
    )


def downgrade() -> None:
    for table in ("blind_votes", "blind_pairs", "reproductions", "run_guesses", "run_notes", "run_points", "training_runs"):
        op.drop_table(table)
