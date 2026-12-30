-- Last edit of each issue's description on GitHub, to tell when someone else
-- changes it. A row with no `edited_at` is a description never edited: it has
-- to exist to tell the first edit from the first time Nexus sees the issue.
CREATE TABLE description_edits (
  task_id   TEXT PRIMARY KEY REFERENCES tasks (id) ON DELETE CASCADE,
  edited_at INTEGER,
  editor    TEXT,
  unread    INTEGER NOT NULL DEFAULT 0 CHECK (unread IN (0, 1)),
  CHECK (unread = 0 OR edited_at IS NOT NULL)
);
