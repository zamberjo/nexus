import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import { UnmetExpectationError, type SqlDatabase, type SqlRow, type SqlStatement, type SqlValue } from './sql-database';

export type Invoke = <T>(command: string, args: Record<string, unknown>) => Promise<T>;

/**
 * `SqlDatabase` over the `db_select` and `db_transaction` commands of the Rust
 * shell (`src-tauri/src/db.rs`), which runs each batch in one transaction.
 * `invoke` is injected so error mapping can be tested without Tauri.
 */
export class TauriSqlDatabase implements SqlDatabase {
	constructor(private readonly invoke: Invoke = tauriInvoke) {}

	async select(sql: string, params: readonly SqlValue[] = []): AsyncResult<readonly SqlRow[], StorageError> {
		try {
			return ok(await this.invoke<SqlRow[]>('db_select', { sql, params }));
		} catch (e) {
			const error = toError(e);
			return err(error.kind === 'StorageError' ? error : new StorageError(error.message));
		}
	}

	async transaction(statements: readonly SqlStatement[]): AsyncResult<void, StorageError | UnmetExpectationError> {
		try {
			await this.invoke<null>('db_transaction', { statements });
			return ok(undefined);
		} catch (e) {
			return err(toError(e));
		}
	}
}

/** Maps the `DbError` serialized by Rust (or any other IPC rejection). */
function toError(e: unknown): StorageError | UnmetExpectationError {
	if (typeof e === 'object' && e !== null && 'kind' in e) {
		const error = e as Record<string, unknown>;
		if (
			error['kind'] === 'unmetExpectation' &&
			typeof error['statementIndex'] === 'number' &&
			typeof error['expected'] === 'number' &&
			typeof error['actual'] === 'number'
		) {
			return new UnmetExpectationError(error['statementIndex'], error['expected'], error['actual']);
		}
		if (error['kind'] === 'storage' && typeof error['message'] === 'string') return new StorageError(error['message']);
	}
	return new StorageError(e instanceof Error ? e.message : String(e));
}
