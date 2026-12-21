import type { AsyncResult } from '#core/shared/result';
import { AppError, type StorageError } from '#core/shared/errors';

/** Values that cross the SQLite boundary: the same ones the schema accepts. */
export type SqlValue = string | number | null;
export type SqlRow = Readonly<Record<string, SqlValue>>;

export interface SqlStatement {
	readonly sql: string;
	readonly params: readonly SqlValue[];
	/**
	 * Rows the statement must affect. On a mismatch the whole transaction is
	 * rolled back and `UnmetExpectationError` is returned with the statement's
	 * index. Repositories use it to detect an `update` on a missing row without
	 * reading it first.
	 */
	readonly expectChanges?: number;
}

/** A statement with `expectChanges` affected a different number of rows. */
export class UnmetExpectationError extends AppError {
	readonly kind = 'UnmetExpectationError' as const;
	constructor(
		readonly statementIndex: number,
		readonly expected: number,
		readonly actual: number
	) {
		super(`statement ${statementIndex} changed ${actual} rows, expected ${expected}`);
	}
}

/**
 * Minimal SQLite port shared by the repositories.
 *
 * Writes always go in a batch (`transaction`) because the real driver lives on
 * the other side of Tauri's IPC: Rust runs the whole batch in one transaction,
 * with no round trips that could leave the database half written. Adapters
 * turn any driver exception into `StorageError`.
 */
export interface SqlDatabase {
	select(sql: string, params?: readonly SqlValue[]): AsyncResult<readonly SqlRow[], StorageError>;
	transaction(statements: readonly SqlStatement[]): AsyncResult<void, StorageError | UnmetExpectationError>;
}
