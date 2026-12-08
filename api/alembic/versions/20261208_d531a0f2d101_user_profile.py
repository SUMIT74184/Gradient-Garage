"""Add public profile fields to users.

Revision ID: d531a0f2d101
Revises: c4e1a7b2d9f0
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "d531a0f2d101"
down_revision = "c4e1a7b2d9f0"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("profile_data", postgresql.JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "profile_data")
