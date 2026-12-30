//! SQLite access for the webview.
//!
//! The core (TypeScript) builds the statements; they are only executed here.
//! Writes arrive in a batch and are applied in a single transaction, so a
//! failure halfway never leaves the database half written.

use std::path::Path;
use std::sync::Mutex;

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{Connection, params_from_iter};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Number, Value};

/// Migrations in order. `PRAGMA user_version` stores how many have been applied.
const MIGRATIONS: &[&str] = &[
    include_str!("../../src/infrastructure/persistence/sqlite/migrations/0001_initial.sql"),
    include_str!(
        "../../src/infrastructure/persistence/sqlite/migrations/0002_project_import_filter.sql"
    ),
    include_str!(
        "../../src/infrastructure/persistence/sqlite/migrations/0003_time_sync_baseline.sql"
    ),
    include_str!(
        "../../src/infrastructure/persistence/sqlite/migrations/0004_task_remote_fields.sql"
    ),
    include_str!("../../src/infrastructure/persistence/sqlite/migrations/0005_github_context.sql"),
    include_str!(
        "../../src/infrastructure/persistence/sqlite/migrations/0006_project_workflow.sql"
    ),
    include_str!(
        "../../src/infrastructure/persistence/sqlite/migrations/0007_project_priority.sql"
    ),
    include_str!("../../src/infrastructure/persistence/sqlite/migrations/0008_github_inbox.sql"),
    include_str!("../../src/infrastructure/persistence/sqlite/migrations/0009_project_fields.sql"),
    include_str!(
        "../../src/infrastructure/persistence/sqlite/migrations/0010_project_item_order.sql"
    ),
    include_str!("../../src/infrastructure/persistence/sqlite/migrations/0011_reopen_column.sql"),
    include_str!("../../src/infrastructure/persistence/sqlite/migrations/0012_fixed_blocks.sql"),
    include_str!(
        "../../src/infrastructure/persistence/sqlite/migrations/0013_description_edits.sql"
    ),
];

pub struct Db(Mutex<Connection>);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Statement {
    sql: String,
    params: Vec<Value>,
    expect_changes: Option<usize>,
}

/// Error serialized to TypeScript, where it becomes `StorageError` or
/// `UnmetExpectationError`.
#[derive(Debug, Serialize, PartialEq)]
#[serde(tag = "kind")]
pub enum DbError {
    #[serde(rename = "storage")]
    Storage { message: String },
    #[serde(rename = "unmetExpectation")]
    UnmetExpectation {
        #[serde(rename = "statementIndex")]
        statement_index: usize,
        expected: usize,
        actual: usize,
    },
}

impl From<rusqlite::Error> for DbError {
    fn from(e: rusqlite::Error) -> Self {
        DbError::Storage {
            message: e.to_string(),
        }
    }
}

type DbResult<T> = Result<T, DbError>;

impl Db {
    pub fn open(path: &Path) -> DbResult<Self> {
        let conn = Connection::open(path)?;
        conn.query_row("PRAGMA journal_mode = WAL", [], |_| Ok(()))?;
        Self::init(conn)
    }

    #[cfg(test)]
    pub fn in_memory() -> DbResult<Self> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(mut conn: Connection) -> DbResult<Self> {
        // `foreign_keys` is per connection and has no effect inside a transaction.
        conn.pragma_update(None, "foreign_keys", true)?;
        conn.pragma_update(None, "busy_timeout", 5000)?;
        migrate(&mut conn)?;
        Ok(Db(Mutex::new(conn)))
    }

    pub fn select(&self, sql: &str, params: &[Value]) -> DbResult<Vec<Map<String, Value>>> {
        let conn = self.lock()?;
        let mut stmt = conn.prepare(sql)?;
        let names: Vec<String> = stmt.column_names().map(String::from).collect();
        let mut rows = stmt.query(params_from_iter(to_sql_params(params)?))?;
        let mut out = Vec::new();
        while let Some(row) = rows.next()? {
            let mut map = Map::with_capacity(names.len());
            for (i, name) in names.iter().enumerate() {
                map.insert(name.clone(), to_json(row.get_ref(i)?)?);
            }
            out.push(map);
        }
        Ok(out)
    }

    pub fn transaction(&self, statements: &[Statement]) -> DbResult<()> {
        let mut conn = self.lock()?;
        let tx = conn.transaction()?;
        for (index, statement) in statements.iter().enumerate() {
            let changes = tx.execute(
                &statement.sql,
                params_from_iter(to_sql_params(&statement.params)?),
            )?;
            if let Some(expected) = statement.expect_changes
                && changes != expected
            {
                // Dropping `tx` without a commit rolls back.
                return Err(DbError::UnmetExpectation {
                    statement_index: index,
                    expected,
                    actual: changes,
                });
            }
        }
        tx.commit()?;
        Ok(())
    }

    fn lock(&self) -> DbResult<std::sync::MutexGuard<'_, Connection>> {
        self.0.lock().map_err(|_| DbError::Storage {
            message: "database lock poisoned".into(),
        })
    }
}

fn migrate(conn: &mut Connection) -> DbResult<()> {
    let applied: i64 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
    for (index, sql) in MIGRATIONS.iter().enumerate().skip(applied.max(0) as usize) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", (index + 1) as i64)?;
        tx.commit()?;
    }
    Ok(())
}

fn to_sql_params(params: &[Value]) -> DbResult<Vec<SqlValue>> {
    params
        .iter()
        .map(|value| match value {
            Value::Null => Ok(SqlValue::Null),
            Value::String(s) => Ok(SqlValue::Text(s.clone())),
            Value::Number(n) => match n.as_i64() {
                Some(i) => Ok(SqlValue::Integer(i)),
                None => Ok(SqlValue::Real(n.as_f64().unwrap_or(f64::NAN))),
            },
            other => Err(DbError::Storage {
                message: format!("unsupported SQL parameter: {other}"),
            }),
        })
        .collect()
}

fn to_json(value: ValueRef<'_>) -> DbResult<Value> {
    Ok(match value {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) => Value::Number(i.into()),
        ValueRef::Real(f) => Number::from_f64(f).map_or(Value::Null, Value::Number),
        ValueRef::Text(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
        ValueRef::Blob(_) => {
            return Err(DbError::Storage {
                message: "BLOB columns are not supported".into(),
            });
        }
    })
}

#[tauri::command]
pub async fn db_select(
    db: tauri::State<'_, Db>,
    sql: String,
    params: Vec<Value>,
) -> DbResult<Vec<Map<String, Value>>> {
    db.select(&sql, &params)
}

#[tauri::command]
pub async fn db_transaction(db: tauri::State<'_, Db>, statements: Vec<Statement>) -> DbResult<()> {
    db.transaction(&statements)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn stmt(sql: &str, params: Vec<Value>, expect_changes: Option<usize>) -> Statement {
        Statement {
            sql: sql.into(),
            params,
            expect_changes,
        }
    }

    #[test]
    fn applies_every_migration_and_does_not_repeat_them() {
        let db = Db::in_memory().unwrap();
        let version = db.select("PRAGMA user_version", &[]).unwrap();
        assert_eq!(version[0]["user_version"], json!(MIGRATIONS.len()));
        migrate(&mut db.0.lock().unwrap()).unwrap();
    }

    #[test]
    fn every_migration_file_is_registered() {
        let dir = concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../src/infrastructure/persistence/sqlite/migrations"
        );
        let files = std::fs::read_dir(dir)
            .unwrap()
            .filter(|entry| {
                entry
                    .as_ref()
                    .unwrap()
                    .path()
                    .extension()
                    .is_some_and(|ext| ext == "sql")
            })
            .count();
        assert_eq!(
            files,
            MIGRATIONS.len(),
            "añade la migración nueva a MIGRATIONS en src-tauri/src/db.rs"
        );
    }

    #[test]
    fn bundled_sqlite_supports_fts5_contentless_delete() {
        let db = Db::in_memory().unwrap();
        db.transaction(&[
            stmt("INSERT INTO tasks (id, title, created_at, updated_at) VALUES ('t', 'Configuración', 1, 1)", vec![], None),
            stmt("UPDATE tasks SET title = 'Ajustes' WHERE id = 't'", vec![], None),
        ])
        .unwrap();
        let rows = db
            .select(
                "SELECT rowid FROM tasks_fts WHERE tasks_fts MATCH ?",
                &[json!("ajustes")],
            )
            .unwrap();
        assert_eq!(rows.len(), 1);
    }

    #[test]
    fn returns_columns_with_their_type() {
        let db = Db::in_memory().unwrap();
        db.transaction(&[stmt(
            "INSERT INTO tasks (id, title, estimate_minutes, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            vec![json!("t"), json!("A"), json!(90), json!(1_795_000_000_000_i64), json!(1_795_000_000_000_i64)],
            None,
        )])
        .unwrap();
        let rows = db
            .select(
                "SELECT id, estimate_minutes, due_date, created_at FROM tasks",
                &[],
            )
            .unwrap();
        assert_eq!(
            Value::Object(rows[0].clone()),
            json!({ "id": "t", "estimate_minutes": 90, "due_date": null, "created_at": 1_795_000_000_000_i64 })
        );
    }

    #[test]
    fn an_unmet_expectation_rolls_back_the_whole_batch() {
        let db = Db::in_memory().unwrap();
        let error = db
            .transaction(&[
                stmt(
                    "INSERT INTO tasks (id, title, created_at, updated_at) VALUES ('t', 'A', 1, 1)",
                    vec![],
                    None,
                ),
                stmt(
                    "UPDATE tasks SET title = 'B' WHERE id = 'ghost'",
                    vec![],
                    Some(1),
                ),
            ])
            .unwrap_err();
        assert_eq!(
            error,
            DbError::UnmetExpectation {
                statement_index: 1,
                expected: 1,
                actual: 0
            }
        );
        assert!(db.select("SELECT id FROM tasks", &[]).unwrap().is_empty());
    }

    #[test]
    fn foreign_keys_are_on() {
        let db = Db::in_memory().unwrap();
        let error = db
            .transaction(&[stmt(
                "INSERT INTO time_entries (id, task_id, started_at, source, created_at, updated_at) VALUES ('e', 'ghost', 1, 'timer', 1, 1)",
                vec![],
                None,
            )])
            .unwrap_err();
        assert!(matches!(error, DbError::Storage { message } if message.contains("FOREIGN KEY")));
    }

    #[test]
    fn error_serializes_as_typescript_expects() {
        let error = DbError::UnmetExpectation {
            statement_index: 2,
            expected: 1,
            actual: 0,
        };
        assert_eq!(
            serde_json::to_value(error).unwrap(),
            json!({ "kind": "unmetExpectation", "statementIndex": 2, "expected": 1, "actual": 0 })
        );
    }
}
