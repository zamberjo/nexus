-- ════════════════════════════════════════════════════════════════════════════
-- Nexus · Migración 0001 · Esquema inicial
--
-- Convenciones:
--   · Instantes: INTEGER epoch en milisegundos UTC (mapean a `Instant`).
--   · Fechas civiles: TEXT 'YYYY-MM-DD' (mapean a `LocalDate`).
--   · Duraciones: INTEGER minutos (mapean a `DurationMinutes`).
--   · `version`: contador para concurrencia optimista (UPDATE ... WHERE version = ?).
--   · `deleted_at`: tombstone. No se borra físicamente nada sincronizable, para
--     que el futuro servidor self-hosted pueda propagar borrados (Fase 3).
--   · NULL significa siempre "ausencia que el negocio admite" (igual que `| null`
--     en el dominio). Los CHECK garantizan que los NULL correlacionados vayan juntos.
-- ════════════════════════════════════════════════════════════════════════════

-- `PRAGMA foreign_keys = ON` es por conexión: lo activa el adaptador al abrir la BD,
-- no esta migración (dentro de una transacción el PRAGMA no tiene efecto).

-- ─── GitHub Projects v2: configuración ──────────────────────────────────────
CREATE TABLE github_project_configs (
    id                       TEXT    PRIMARY KEY,
    owner_login              TEXT    NOT NULL,              -- org o usuario dueño del Project
    owner_type               TEXT    NOT NULL CHECK (owner_type IN ('organization', 'user')),
    project_number           INTEGER NOT NULL CHECK (project_number > 0),
    project_node_id          TEXT    NOT NULL UNIQUE,        -- PVT_xxx (GraphQL)
    title                    TEXT    NOT NULL,
    -- ProjectFieldMapping: qué Custom Field representa cada concepto.
    status_field_id          TEXT    NOT NULL,               -- single-select "Status" (columnas)
    estimate_field_id        TEXT,                           -- número: estimación
    time_spent_field_id      TEXT,                           -- número: tiempo imputado
    time_field_unit          TEXT    NOT NULL DEFAULT 'hours' CHECK (time_field_unit IN ('hours', 'minutes')),
    -- Política de sincronización de tiempo (TimeSyncPolicy).
    rounding_increment_min   INTEGER NOT NULL DEFAULT 15 CHECK (rounding_increment_min BETWEEN 1 AND 60),
    rounding_mode            TEXT    NOT NULL DEFAULT 'nearest' CHECK (rounding_mode IN ('up', 'nearest', 'down')),
    minimum_delta_min        INTEGER NOT NULL DEFAULT 15 CHECK (minimum_delta_min >= 0),
    push_while_running       INTEGER NOT NULL DEFAULT 0 CHECK (push_while_running IN (0, 1)),
    post_summary_comment     INTEGER NOT NULL DEFAULT 0 CHECK (post_summary_comment IN (0, 1)),
    last_pulled_at           INTEGER,                        -- NULL = nunca sincronizado
    created_at               INTEGER NOT NULL,
    updated_at               INTEGER NOT NULL,
    UNIQUE (owner_login, project_number)
);

-- Columnas del Kanban = opciones del campo Status, en el orden de GitHub.
CREATE TABLE project_status_options (
    config_id   TEXT    NOT NULL REFERENCES github_project_configs (id) ON DELETE CASCADE,
    option_id   TEXT    NOT NULL,
    name        TEXT    NOT NULL,
    color       TEXT,
    position    INTEGER NOT NULL,
    PRIMARY KEY (config_id, option_id)
);

-- Repositorios cuyas issues se descargan para un Project.
CREATE TABLE tracked_repositories (
    config_id   TEXT NOT NULL REFERENCES github_project_configs (id) ON DELETE CASCADE,
    owner       TEXT NOT NULL,
    name        TEXT NOT NULL,
    PRIMARY KEY (config_id, owner, name)
) WITHOUT ROWID;

-- ─── Tareas (agregado Task) ─────────────────────────────────────────────────
CREATE TABLE tasks (
    id                  TEXT    PRIMARY KEY,
    title               TEXT    NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 256),
    priority            TEXT    NOT NULL DEFAULT 'none'
                                CHECK (priority IN ('none', 'low', 'medium', 'high', 'urgent')),
    estimate_minutes    INTEGER CHECK (estimate_minutes >= 0),
    due_date            TEXT    CHECK (due_date IS NULL OR due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    completed_at        INTEGER,
    -- Vínculo con GitHub (GitHubLink | null): o todo o nada.
    gh_repo_owner       TEXT,
    gh_repo_name        TEXT,
    gh_issue_number     INTEGER CHECK (gh_issue_number > 0),
    gh_issue_node_id    TEXT    UNIQUE,
    gh_project_item_id  TEXT    UNIQUE,                     -- PVTI_xxx; NULL si la issue no está en un Project
    gh_project_config_id TEXT   REFERENCES github_project_configs (id) ON DELETE SET NULL,
    -- Columna del Kanban (KanbanColumn | null).
    kanban_option_id    TEXT,
    kanban_column_name  TEXT,
    -- Estado remoto conocido, para detección de conflictos en el sync.
    gh_remote_updated_at INTEGER,
    created_at          INTEGER NOT NULL,
    updated_at          INTEGER NOT NULL CHECK (updated_at >= created_at),
    version             INTEGER NOT NULL DEFAULT 1,
    deleted_at          INTEGER,

    CHECK ((gh_repo_owner IS NULL) = (gh_repo_name IS NULL)
       AND (gh_repo_owner IS NULL) = (gh_issue_number IS NULL)
       AND (gh_repo_owner IS NULL) = (gh_issue_node_id IS NULL)),
    CHECK (gh_project_item_id IS NULL OR gh_issue_node_id IS NOT NULL),
    CHECK ((kanban_option_id IS NULL) = (kanban_column_name IS NULL)),
    CHECK (kanban_option_id IS NULL OR gh_project_item_id IS NOT NULL)
);

-- Búsqueda instantánea por #id de issue (con o sin repo). COLLATE NOCASE: GitHub no distingue mayúsculas.
CREATE UNIQUE INDEX ux_tasks_issue
    ON tasks (gh_repo_owner COLLATE NOCASE, gh_repo_name COLLATE NOCASE, gh_issue_number)
    WHERE gh_issue_number IS NOT NULL;
CREATE INDEX ix_tasks_issue_number ON tasks (gh_issue_number) WHERE gh_issue_number IS NOT NULL;
CREATE INDEX ix_tasks_kanban       ON tasks (gh_project_config_id, kanban_option_id) WHERE deleted_at IS NULL;
CREATE INDEX ix_tasks_open         ON tasks (completed_at, due_date) WHERE deleted_at IS NULL;

-- PRs vinculados (entidad LinkedPullRequest dentro del agregado Task).
CREATE TABLE linked_pull_requests (
    task_id            TEXT    NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
    repo_owner         TEXT    NOT NULL,
    repo_name          TEXT    NOT NULL,
    pr_number          INTEGER NOT NULL CHECK (pr_number > 0),
    node_id            TEXT    NOT NULL,
    title              TEXT    NOT NULL,
    url                TEXT    NOT NULL CHECK (url LIKE 'https://%'),
    state              TEXT    NOT NULL CHECK (state IN ('draft', 'open', 'in_review', 'merged', 'closed')),
    remote_updated_at  INTEGER NOT NULL,
    PRIMARY KEY (task_id, node_id)
) WITHOUT ROWID;
CREATE INDEX ix_linked_prs_number ON linked_pull_requests (pr_number);

-- Índice full-text de títulos para la Command Palette (sin tildes + prefijos).
-- Contentless (no duplica el texto); requiere SQLite >= 3.43 por `contentless_delete`.
CREATE VIRTUAL TABLE tasks_fts USING fts5 (
    title,
    repo,
    content = '',
    contentless_delete = 1,
    tokenize = 'unicode61 remove_diacritics 2',
    prefix = '2 3'
);
CREATE TRIGGER tasks_fts_ai AFTER INSERT ON tasks BEGIN
    INSERT INTO tasks_fts (rowid, title, repo)
    VALUES (new.rowid, new.title, coalesce(new.gh_repo_owner || '/' || new.gh_repo_name, ''));
END;
CREATE TRIGGER tasks_fts_ad AFTER DELETE ON tasks BEGIN
    DELETE FROM tasks_fts WHERE rowid = old.rowid;
END;
CREATE TRIGGER tasks_fts_au AFTER UPDATE OF title, gh_repo_owner, gh_repo_name ON tasks BEGIN
    DELETE FROM tasks_fts WHERE rowid = old.rowid;
    INSERT INTO tasks_fts (rowid, title, repo)
    VALUES (new.rowid, new.title, coalesce(new.gh_repo_owner || '/' || new.gh_repo_name, ''));
END;

-- ─── Time tracking (agregado TimeEntry) ─────────────────────────────────────
CREATE TABLE time_entries (
    id          TEXT    PRIMARY KEY,
    task_id     TEXT    NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
    started_at  INTEGER NOT NULL,
    ended_at    INTEGER CHECK (ended_at IS NULL OR ended_at >= started_at),   -- NULL = cronómetro en marcha
    source      TEXT    NOT NULL CHECK (source IN ('timer', 'manual')),
    note        TEXT,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    version     INTEGER NOT NULL DEFAULT 1,
    deleted_at  INTEGER,
    CHECK (source = 'timer' OR ended_at IS NOT NULL)
);
CREATE INDEX ix_time_entries_task ON time_entries (task_id, started_at) WHERE deleted_at IS NULL;
-- Como mucho UN cronómetro activo en toda la app.
CREATE UNIQUE INDEX ux_time_entries_single_running
    ON time_entries ((ended_at IS NULL))
    WHERE ended_at IS NULL AND deleted_at IS NULL;

-- Último valor de tiempo imputado escrito con éxito en GitHub por tarea (TimeSyncPolicy.lastSyncedFieldValue).
CREATE TABLE task_time_sync_state (
    task_id             TEXT    PRIMARY KEY REFERENCES tasks (id) ON DELETE CASCADE,
    last_synced_value   REAL    NOT NULL,
    last_synced_minutes INTEGER NOT NULL,
    synced_at           INTEGER NOT NULL
) WITHOUT ROWID;

-- ─── Planificación diaria (agregado DailyPlan) ──────────────────────────────
CREATE TABLE daily_plans (
    plan_date         TEXT    PRIMARY KEY
                              CHECK (plan_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    capacity_minutes  INTEGER NOT NULL CHECK (capacity_minutes BETWEEN 0 AND 1440),
    created_at        INTEGER NOT NULL,
    updated_at        INTEGER NOT NULL,
    version           INTEGER NOT NULL DEFAULT 1
) WITHOUT ROWID;

CREATE TABLE daily_plan_items (
    plan_date  TEXT    NOT NULL REFERENCES daily_plans (plan_date) ON DELETE CASCADE,
    task_id    TEXT    NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
    position   INTEGER NOT NULL CHECK (position >= 0),
    added_at   INTEGER NOT NULL,
    PRIMARY KEY (plan_date, task_id)
) WITHOUT ROWID;
CREATE INDEX ix_daily_plan_items_task ON daily_plan_items (task_id);

-- ─── Outbox / cola local de sincronización ──────────────────────────────────
-- Cada cambio local que debe llegar a GitHub se encola aquí EN LA MISMA
-- TRANSACCIÓN que el cambio de dominio: la UI responde al instante y un worker
-- sube los cambios con reintentos y backoff.
--
-- · `idempotency_key`: única; reintentar un item nunca duplica efectos.
-- · `coalesce_key`: operaciones de "último valor gana" (p.ej. set_time_spent de
--   la tarea X) comparten clave; el índice parcial garantiza un único item
--   pendiente por clave y el adaptador hace UPSERT sustituyendo el payload.
CREATE TABLE sync_outbox (
    id               TEXT    PRIMARY KEY,
    aggregate_type   TEXT    NOT NULL,                       -- 'Task', 'TimeEntry', ...
    aggregate_id     TEXT    NOT NULL,
    operation        TEXT    NOT NULL CHECK (operation IN (
                                 'set_time_spent',           -- Custom Field numérico de tiempo imputado
                                 'set_estimate',             -- Custom Field numérico de estimación
                                 'move_to_column',           -- campo Status del Project
                                 'set_issue_state',          -- cerrar / reabrir issue
                                 'post_time_summary'         -- comentario de resumen en la issue
                             )),
    payload          TEXT    NOT NULL CHECK (json_valid(payload)),
    idempotency_key  TEXT    NOT NULL UNIQUE,
    coalesce_key     TEXT,
    status           TEXT    NOT NULL DEFAULT 'pending'
                             CHECK (status IN ('pending', 'in_flight', 'done', 'failed', 'dead')),
    attempts         INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at  INTEGER NOT NULL,                       -- backoff exponencial / rate limit reset
    last_error_kind  TEXT,                                   -- NetworkError, GitHubRateLimitError, SyncConflictError...
    last_error       TEXT,
    created_at       INTEGER NOT NULL,
    updated_at       INTEGER NOT NULL,
    completed_at     INTEGER,
    CHECK ((status = 'done') = (completed_at IS NOT NULL))
);
CREATE INDEX ix_outbox_ready ON sync_outbox (status, next_attempt_at) WHERE status IN ('pending', 'failed');
CREATE INDEX ix_outbox_aggregate ON sync_outbox (aggregate_type, aggregate_id);
CREATE UNIQUE INDEX ux_outbox_coalesce_pending
    ON sync_outbox (coalesce_key)
    WHERE coalesce_key IS NOT NULL AND status IN ('pending', 'failed');

-- ─── Log de eventos de dominio (append-only) ────────────────────────────────
-- Hoy: auditoría y depuración. Fase 3: fuente de delta-sync con el servidor
-- self-hosted (cada dispositivo envía sus eventos desde `seq` > último ack).
CREATE TABLE domain_events (
    seq             INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id        TEXT    NOT NULL UNIQUE,
    aggregate_type  TEXT    NOT NULL,
    aggregate_id    TEXT    NOT NULL,
    event_type      TEXT    NOT NULL,
    payload         TEXT    NOT NULL CHECK (json_valid(payload)),
    occurred_at     INTEGER NOT NULL,
    device_id       TEXT    NOT NULL,
    pushed_at       INTEGER                                  -- NULL = aún no enviado al servidor de sync
);
CREATE INDEX ix_domain_events_aggregate ON domain_events (aggregate_type, aggregate_id, seq);
CREATE INDEX ix_domain_events_unpushed  ON domain_events (seq) WHERE pushed_at IS NULL;

-- ─── Ajustes de la app ──────────────────────────────────────────────────────
-- Las credenciales (PAT / OAuth) NUNCA se guardan aquí: van al keychain del SO.
CREATE TABLE app_settings (
    key         TEXT PRIMARY KEY,
    value       TEXT NOT NULL CHECK (json_valid(value)),
    updated_at  INTEGER NOT NULL
) WITHOUT ROWID;

INSERT INTO app_settings (key, value, updated_at) VALUES
    ('planning.default_capacity_minutes', '360', 0),
    ('planning.auto_schedule', '{"preferredColumns":["In Progress","Todo"],"excludedColumns":["Done"],"unestimatedFallbackMinutes":null}', 0);
