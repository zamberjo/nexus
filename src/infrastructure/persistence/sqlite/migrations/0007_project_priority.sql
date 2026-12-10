-- Prioridad de las issues desde un campo single-select del Project (P0, P1,
-- P2…): qué campo es y sus opciones en orden (JSON: [{optionId, name}]; la
-- primera es la más prioritaria). NULL: el Project no tiene prioridad.
ALTER TABLE github_project_configs ADD COLUMN priority_field_id TEXT;
ALTER TABLE github_project_configs ADD COLUMN priority_options TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(priority_options));

-- Opción de prioridad en la que GitHub y Nexus coincidían por última vez (reconciliación en tres vías).
ALTER TABLE task_remote_fields ADD COLUMN priority_option_id TEXT;
