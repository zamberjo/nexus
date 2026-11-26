-- Estado de la subida del tiempo imputado por tarea. Sustituye a
-- task_time_sync_state (nunca se llegó a usar) para guardar también la base:
-- el valor que tenía el Custom Field de tiempo cuando Nexus empezó a seguir
-- la issue. Lo que se sube es base + tiempo de Nexus, así no se borra el
-- tiempo apuntado antes o desde otra herramienta.
DROP TABLE task_time_sync_state;

CREATE TABLE task_time_sync (
    task_id             TEXT    PRIMARY KEY REFERENCES tasks (id) ON DELETE CASCADE,
    baseline_minutes    INTEGER NOT NULL CHECK (baseline_minutes >= 0),
    last_synced_value   REAL,                                -- último valor escrito con éxito en GitHub
    last_synced_minutes INTEGER,
    synced_at           INTEGER,
    CHECK ((last_synced_value IS NULL) = (last_synced_minutes IS NULL)
       AND (last_synced_value IS NULL) = (synced_at IS NULL))
) WITHOUT ROWID;
