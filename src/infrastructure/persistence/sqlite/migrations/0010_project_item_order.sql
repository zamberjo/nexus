-- Orden manual de las tarjetas de cada Project en GitHub (ids de item de
-- arriba abajo, JSON). Lo escribe la descarga si cambia; el Kanban ordena con él.
CREATE TABLE github_project_item_order (
  config_id TEXT PRIMARY KEY REFERENCES github_project_configs (id) ON DELETE CASCADE,
  item_ids  TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(item_ids))
);
