"""index foreign keys that are filtered on or cascaded through

Revision ID: d89d98980ce0
Revises: d3f8b1a6c2e4
Create Date: 2026-12-17

Postgres doesn't index a foreign key by itself. Listing a user's templates
and routines filtered these unindexed, and deleting a workout scanned
pr_events and user_achievements for its cascade.
"""
from alembic import op

revision = 'd89d98980ce0'
down_revision = 'd3f8b1a6c2e4'
branch_labels = None
depends_on = None

INDEXES = [
    ('workout_templates', 'user_id'),
    ('workout_template_exercises', 'workout_template_id'),
    ('routines', 'user_id'),
    ('routine_days', 'routine_id'),
    ('pr_events', 'workout_id'),
    ('user_achievements', 'workout_id'),
]


def upgrade():
    for table, column in INDEXES:
        op.create_index(f'ix_{table}_{column}', table, [column])


def downgrade():
    for table, column in reversed(INDEXES):
        op.drop_index(f'ix_{table}_{column}', table_name=table)
