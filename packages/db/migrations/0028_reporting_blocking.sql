-- U32: Reporting/Blocking & Retention Rules
-- Expand-only migration: adds user_reports, user_blocks, and extends conversations.

-- ── user_reports ──────────────────────────────────────────────────────────────
CREATE TABLE user_reports (
  id text PRIMARY KEY,
  reporter_id text NOT NULL REFERENCES users(id),
  subject_kind text NOT NULL CHECK (subject_kind IN ('vendor', 'listing', 'review', 'message', 'user')),
  subject_id text NOT NULL,
  reason text NOT NULL CHECK (reason IN (
    'spam', 'misleading', 'offensive', 'fake', 'inappropriate_content',
    'harassment', 'other'
  )),
  detail text,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_reports_reporter_id_idx ON user_reports(reporter_id);
CREATE INDEX user_reports_subject_idx ON user_reports(subject_kind, subject_id);
CREATE INDEX user_reports_state_idx ON user_reports(state);

-- ── user_blocks ───────────────────────────────────────────────────────────────
CREATE TABLE user_blocks (
  id text PRIMARY KEY,
  blocker_id text NOT NULL REFERENCES users(id),
  blocked_id text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id)
);
CREATE INDEX user_blocks_blocker_id_idx ON user_blocks(blocker_id);
CREATE INDEX user_blocks_blocked_id_idx ON user_blocks(blocked_id);

-- ── conversations: add retention columns ─────────────────────────────────────
ALTER TABLE conversations
  ADD COLUMN retention_held boolean NOT NULL DEFAULT false,
  ADD COLUMN purged_at timestamptz;
