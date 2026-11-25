import { describe, expect, it } from 'vitest';
import { TauriSqlDatabase, type Invoke } from '#infrastructure/persistence/sqlite/tauri-sql-database';
import { unwrap, unwrapErr } from '../../support/fixtures';

const rejecting = (reason: unknown): Invoke => () => Promise.reject(reason);

describe('Adaptador SQLite de Tauri', () => {
	it('envía el lote a db_transaction tal cual, con expectChanges', async () => {
		const calls: [string, Record<string, unknown>][] = [];
		const db = new TauriSqlDatabase(async (command, args) => {
			calls.push([command, args]);
			return null as never;
		});
		const statements = [{ sql: 'UPDATE tasks SET title = ? WHERE id = ?', params: ['A', 't'], expectChanges: 1 }];
		unwrap(await db.transaction(statements));
		expect(calls).toEqual([['db_transaction', { statements }]]);
	});

	it('una expectativa incumplida en Rust llega como UnmetExpectationError', async () => {
		const db = new TauriSqlDatabase(rejecting({ kind: 'unmetExpectation', statementIndex: 0, expected: 1, actual: 0 }));
		const error = unwrapErr(await db.transaction([]));
		expect(error.kind).toBe('UnmetExpectationError');
		expect(error).toMatchObject({ statementIndex: 0, expected: 1, actual: 0 });
	});

	it.each([
		[{ kind: 'storage', message: 'UNIQUE constraint failed: tasks.id' }, 'UNIQUE constraint failed: tasks.id'],
		['command db_select not found', 'command db_select not found'],
		[new Error('IPC unavailable'), 'IPC unavailable']
	])('cualquier otro rechazo (%j) es un StorageError con su mensaje', async (reason, message) => {
		const error = unwrapErr(await new TauriSqlDatabase(rejecting(reason)).select('SELECT 1'));
		expect(error.kind).toBe('StorageError');
		expect(error.message).toBe(message);
	});
});
