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

/** Migraciones en orden, las mismas que aplica el shell de Rust al arrancar. */
export function migrations(): string[] {
	return readdirSync(MIGRATIONS_DIR)
		.filter((f) => f.endsWith('.sql'))
		.sort()
		.map((f) => readFileSync(join(MIGRATIONS_DIR, f), 'utf8'));
}

/**
 * Driver de `SqlDatabase` sobre `node:sqlite` para los tests. Se comporta como
 * el de Tauri: lote en una transacción, `expectChanges` y errores como `Err`.
 */
export class NodeSqliteDatabase implements SqlDatabase {
	/** Llamadas recibidas: en escritorio cada una es un viaje a Rust por IPC. */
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
