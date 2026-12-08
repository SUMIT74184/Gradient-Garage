"""training reports, GGUF repo, and how each benchmark score was produced

Revision ID: c4e1a7b2d9f0
Revises: 494f0d1e2fd3
Create Date: 2026-12-08 13:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = 'c4e1a7b2d9f0'
down_revision: Union[str, Sequence[str], None] = '494f0d1e2fd3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('models', sa.Column('training', postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column('models', sa.Column('gguf', sa.String(length=200), nullable=True))
    op.add_column('benchmarks', sa.Column('command', sa.Text(), nullable=True))
    op.add_column('benchmarks', sa.Column('evaluated_at', sa.Date(), nullable=True))
    op.add_column('benchmarks', sa.Column('commit', sa.String(length=64), nullable=True))
    op.add_column('benchmarks', sa.Column('outputs_url', sa.Text(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('benchmarks', 'outputs_url')
    op.drop_column('benchmarks', 'commit')
    op.drop_column('benchmarks', 'evaluated_at')
    op.drop_column('benchmarks', 'command')
    op.drop_column('models', 'gguf')
    op.drop_column('models', 'training')
