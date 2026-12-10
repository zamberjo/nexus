-- Inbox de GitHub. Lo que se descarga (búsquedas, notificaciones y actividad
-- de los repos seguidos) se guarda entero como copia para verlo sin red; el
-- triaje (hecho, pospuesto, silenciado, leído) es de Nexus y se guarda por
-- elemento (`owner/repo#n` u `owner/repo@tag`).
CREATE TABLE github_inbox_snapshot (
  id                      INTEGER PRIMARY KEY CHECK (id = 1),
  fetched_at              INTEGER NOT NULL,
  items                   TEXT NOT NULL CHECK (json_valid(items)),
  notifications_available INTEGER NOT NULL CHECK (notifications_available IN (0, 1))
);

-- `done_at_version`/`read_version`: el `updatedAt` del elemento cuando se
-- marcó; si en GitHub cambia después, vuelve a aparecer (sin leer).
-- `remote_pending`: «hecho» o «silenciar» que falta reflejar en GitHub (sin red).
CREATE TABLE github_inbox_triage (
  item_key        TEXT PRIMARY KEY,
  done_at_version INTEGER,
  done_at         INTEGER,
  snoozed_until   INTEGER,
  muted           INTEGER NOT NULL DEFAULT 0 CHECK (muted IN (0, 1)),
  read_version    INTEGER,
  remote_pending  TEXT CHECK (remote_pending IN ('done', 'mute')),
  CHECK ((done_at_version IS NULL) = (done_at IS NULL))
);

-- Repos seguidos y cuánto ruido se quiere de cada uno (acumulativo).
CREATE TABLE github_followed_repositories (
  repository TEXT PRIMARY KEY COLLATE NOCASE,
  level      TEXT NOT NULL CHECK (level IN ('silent', 'releases', 'prs', 'all')),
  created_at INTEGER NOT NULL
);

-- Búsquedas de GitHub guardadas con nombre, en el orden en que se crearon.
CREATE TABLE github_saved_searches (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(trim(name)) > 0),
  query      TEXT NOT NULL CHECK (length(trim(query)) > 0),
  created_at INTEGER NOT NULL
);
