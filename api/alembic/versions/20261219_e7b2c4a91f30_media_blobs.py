"""Table for uploaded image bytes (MEDIA_STORAGE=database).

Revision ID: e7b2c4a91f30
Revises: d531a0f2d101
"""
from alembic import op
import sqlalchemy as sa

revision = "e7b2c4a91f30"
down_revision = "d531a0f2d101"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "media_blobs",
        sa.Column("key", sa.String(length=200), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_media_blobs")),
    )


def downgrade() -> None:
    op.drop_table("media_blobs")
