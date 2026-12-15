"""server-side branches report 'preview', not 'success'

A data migration only, with no schema change (arch decision B14, bug L-018). The
server-side branch engine re-runs LLM calls but never runs tools or the agent's own
code, so it cannot know whether an edit fixes a run. It used to store
status='success' anyway, and the dashboard read that as "Branch fixed the run".
New server branches now store 'preview'. This relabels the old ones to match, so
the public demo instance stops showing "fixed" for branches that proved nothing.

A server branch is a trace with branched_from_trace_id set and either
replay_mode='server', or no replay_mode (older than d4a1c2e3f5b6) plus a span
carrying a server-only marker: dry_run=true or replay='stored_passthrough'.
This is the same rule the dashboard uses in lib/diff.ts. SDK-side branches
(replay_mode='sdk') ran the real code, so their success is real and stays.

Reversible: only this engine ever writes 'preview', so downgrade maps it back.

Revision ID: 2bb6cea9f696
Revises: e5b2d9c4a7f1
Create Date: 2026-12-15
"""
from typing import Sequence, Union

from alembic import op

revision: str = '2bb6cea9f696'
down_revision: Union[str, None] = 'e5b2d9c4a7f1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_SERVER_BRANCH = """
    t.branched_from_trace_id IS NOT NULL
    AND (
        t.replay_mode = 'server'
        OR (
            t.replay_mode IS NULL
            AND EXISTS (
                SELECT 1 FROM spans s
                WHERE s.trace_id = t.id
                  AND ((s.metadata ->> 'dry_run') = 'true'
                       OR (s.metadata ->> 'replay') = 'stored_passthrough')
            )
        )
    )
"""


def upgrade() -> None:
    op.execute(f"""
        UPDATE replays r
        SET diff_summary = jsonb_set(r.diff_summary, '{{status}}', '"preview"')
        FROM traces t
        WHERE r.new_trace_id = t.id
          AND t.status = 'success'
          AND r.diff_summary ->> 'status' = 'success'
          AND {_SERVER_BRANCH}
    """)
    op.execute(f"""
        UPDATE traces t SET status = 'preview'
        WHERE t.status = 'success' AND {_SERVER_BRANCH}
    """)


def downgrade() -> None:
    op.execute("""
        UPDATE replays r
        SET diff_summary = jsonb_set(r.diff_summary, '{status}', '"success"')
        WHERE r.diff_summary ->> 'status' = 'preview'
    """)
    op.execute("UPDATE traces SET status = 'success' WHERE status = 'preview'")
