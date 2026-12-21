import { describe, expect, it } from 'vitest';
import { TauriSqlDatabase, type Invoke } from '#infrastructure/persistence/sqlite/tauri-sql-database';
import { unwrap, unwrapErr } from '../../support/fixtures';

const rejecting = (reason: unknown): Invoke => () => Promise.reject(reason);

describe('Tauri SQLite adapter', () => {
	it('sends the batch to db_transaction as is, with expectChanges', async () => {
		const calls: [string, Record<string, unknown>][] = [];
		const db = new TauriSqlDatabase(async (command, args) => {
			calls.push([command, args]);
			return null as never;
		});
		const statements = [{ sql: 'UPDATE tasks SET title = ? WHERE id = ?', params: ['A', 't'], expectChanges: 1 }];
		unwrap(await db.transaction(statements));
		expect(calls).toEqual([['db_transaction', { statements }]]);
	});

	it('an unmet expectation in Rust arrives as UnmetExpectationError', async () => {
		const db = new TauriSqlDatabase(rejecting({ kind: 'unmetExpectation', statementIndex: 0, expected: 1, actual: 0 }));
		const error = unwrapErr(await db.transaction([]));
		expect(error.kind).toBe('UnmetExpectationError');
		expect(error).toMatchObject({ statementIndex: 0, expected: 1, actual: 0 });
	});

	it.each([
		[{ kind: 'storage', message: 'UNIQUE constraint failed: tasks.id' }, 'UNIQUE constraint failed: tasks.id'],
		['command db_select not found', 'command db_select not found'],
		[new Error('IPC unavailable'), 'IPC unavailable']
	])('any other rejection (%j) is a StorageError with its message', async (reason, message) => {
		const error = unwrapErr(await new TauriSqlDatabase(rejecting(reason)).select('SELECT 1'));
		expect(error.kind).toBe('StorageError');
		expect(error.message).toBe(message);
	});
});
