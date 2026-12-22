-- Column a task moves to when it is reopened in Nexus (NULL: it stays where it
-- is). Existing Projects start with the one they use when the timer starts,
-- which is their "In Progress" unless it was changed.
ALTER TABLE github_project_configs ADD COLUMN on_reopen_option_id TEXT;
UPDATE github_project_configs SET on_reopen_option_id = on_start_option_id;
