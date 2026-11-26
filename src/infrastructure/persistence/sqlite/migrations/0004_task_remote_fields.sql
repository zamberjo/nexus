-- Último valor de columna (opción de Status) y estimación en el que GitHub y
-- Nexus coincidían para cada tarea de un Project: la referencia de la
-- reconciliación en tres vías. Al descargar, si GitHub ha cambiado respecto a
-- esta referencia, gana GitHub; si no, se conserva el cambio local, que la
-- subida escribe en GitHub antes de mover la referencia.
CREATE TABLE task_remote_fields (
    task_id           TEXT    PRIMARY KEY REFERENCES tasks (id) ON DELETE CASCADE,
    status_option_id  TEXT,
    estimate_minutes  INTEGER CHECK (estimate_minutes IS NULL OR estimate_minutes >= 0),
    synced_at         INTEGER NOT NULL
) WITHOUT ROWID;
