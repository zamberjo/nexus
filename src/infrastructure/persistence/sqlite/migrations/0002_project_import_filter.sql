-- Filtro de importación de cada Project v2: qué items se convierten en tareas
-- de Nexus al descargar. Solo decide las altas: una tarea que ya existe se
-- sigue actualizando aunque su item deje de pasar el filtro.

-- Solo issues asignadas al dueño del token (como `assignee:@me` en GitHub).
ALTER TABLE github_project_configs
    ADD COLUMN only_assigned_to_me INTEGER NOT NULL DEFAULT 1 CHECK (only_assigned_to_me IN (0, 1));

-- Columnas cuyos items no se importan (Backlog, Done...).
ALTER TABLE project_status_options
    ADD COLUMN excluded_from_import INTEGER NOT NULL DEFAULT 0 CHECK (excluded_from_import IN (0, 1));
