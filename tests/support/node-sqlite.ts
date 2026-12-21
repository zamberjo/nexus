import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import {
	UnmetExpectationError,
	type SqlDatabase,
	type SqlRow,
	type SqlStatement,
	type SqlValue
} from '#infrastructure/persistence/sqlite/sql-database';

const MIGRATIONS_DIR = join(import.meta.dirname, '../../src/infrastructure/persistence/sqlite/migrations');

/** Migrations in order, the same ones the Rust shell applies on startup. */
export function migrations(): string[] {
	return readdirSync(MIGRATIONS_DIR)
		.filter((f) => f.endsWith('.sql'))
		.sort()
		.map((f) => readFileSync(join(MIGRATIONS_DIR, f), 'utf8'));
}

/**
 * `SqlDatabase` driver over `node:sqlite` for the tests. It behaves like the
 * Tauri one: a batch in one transaction, `expectChanges` and errors as `Err`.
 */
export class NodeSqliteDatabase implements SqlDatabase {
	/** Calls received: on desktop each one is an IPC round trip to Rust. */
	readonly calls = { select: 0, transaction: 0 };

	private constructor(readonly raw: DatabaseSync) {}

	static inMemory(): NodeSqliteDatabase {
		const raw = new DatabaseSync(':memory:');
		raw.exec('PRAGMA foreign_keys = ON');
		for (const sql of migrations()) raw.exec(sql);
		return new NodeSqliteDatabase(raw);
	}

	async select(sql: string, params: readonly SqlValue[] = []): AsyncResult<readonly SqlRow[], StorageError> {
		this.calls.select++;
		try {
			return ok(this.raw.prepare(sql).all(...(params as SQLInputValue[])) as SqlRow[]);
		} catch (e) {
			return err(new StorageError(String(e)));
		}
	}

	async transaction(statements: readonly SqlStatement[]): AsyncResult<void, StorageError | UnmetExpectationError> {
		this.calls.transaction++;
		this.raw.exec('BEGIN');
		try {
			for (const [index, statement] of statements.entries()) {
				const { changes } = this.raw.prepare(statement.sql).run(...(statement.params as SQLInputValue[]));
				if (statement.expectChanges !== undefined && Number(changes) !== statement.expectChanges) {
					this.raw.exec('ROLLBACK');
					return err(new UnmetExpectationError(index, statement.expectChanges, Number(changes)));
				}
			}
			this.raw.exec('COMMIT');
			return ok(undefined);
		} catch (e) {
			this.raw.exec('ROLLBACK');
			return err(new StorageError(String(e)));
		}
	}
}
