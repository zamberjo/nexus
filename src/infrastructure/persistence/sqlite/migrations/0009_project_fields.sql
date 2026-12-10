-- Los demás campos del Project de una issue (Sprint, Domains, Spent…), ya
-- como texto: [{name, value}]. Solo se enseñan; se reescriben en cada descarga.
ALTER TABLE tasks ADD COLUMN gh_fields TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(gh_fields));
