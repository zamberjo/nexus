-- Contexto de GitHub que Nexus muestra en filas y tarjetas sin editarlo:
-- labels (con su color), personas asignadas y comentarios de la issue, y
-- rama y checks/CI de cada PR vinculada. Se reescriben en cada descarga.
ALTER TABLE tasks ADD COLUMN gh_labels TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(gh_labels));
ALTER TABLE tasks ADD COLUMN gh_assignees TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(gh_assignees));
ALTER TABLE tasks ADD COLUMN gh_comment_count INTEGER NOT NULL DEFAULT 0 CHECK (gh_comment_count >= 0);

ALTER TABLE linked_pull_requests ADD COLUMN branch TEXT;
-- checks_*: todo NULL si la PR no tiene checks.
ALTER TABLE linked_pull_requests ADD COLUMN checks_state TEXT CHECK (checks_state IS NULL OR checks_state IN ('pending', 'success', 'failure'));
ALTER TABLE linked_pull_requests ADD COLUMN checks_passed INTEGER CHECK (checks_passed IS NULL OR checks_passed >= 0);
ALTER TABLE linked_pull_requests ADD COLUMN checks_total INTEGER CHECK (checks_total IS NULL OR checks_total >= 0);
