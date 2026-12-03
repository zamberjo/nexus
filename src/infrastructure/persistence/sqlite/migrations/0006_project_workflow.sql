-- Flujo de trabajo de cada Project: a qué columna pasa una tarea al iniciar
-- su cronómetro y al completarla en Nexus (NULL: no se mueve). Una opción que
-- desaparece de GitHub deja la regla sin destino (la quita la descarga).
ALTER TABLE github_project_configs ADD COLUMN on_start_option_id TEXT;
ALTER TABLE github_project_configs ADD COLUMN on_complete_option_id TEXT;

-- Si la issue estaba cerrada la última vez que GitHub y Nexus coincidían
-- (NULL: no se sabe, filas de antes). Con esto, una tarea completada en Nexus
-- solo se reabre cuando en GitHub se reabre la issue o se mueve de columna.
ALTER TABLE task_remote_fields ADD COLUMN issue_closed INTEGER CHECK (issue_closed IS NULL OR issue_closed IN (0, 1));
