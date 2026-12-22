import { FixedIdle } from '../../support/fixed-idle';
import { FixedUpdates } from '../../support/fixed-updates';
import { describe, expect, it } from 'vitest';
import { createNexus } from '#infrastructure/di/container';
import { WIPED_TABLES } from '#infrastructure/settings/sqlite-local-data';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { RecordingBrowser } from '../../support/recording-browser';
import { at, day, SequentialIds, TestClock, unwrap } from '../../support/fixtures';

/** Schema tables that hold data (without SQLite internals or FTS shadow tables). */
function dataTables(db: NodeSqliteDatabase): string[] {
	return (db.raw.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'tasks_fts%' ORDER BY name`).all() as { name: string }[]).map(
		(r) => r.name
	);
}

const rows = (db: NodeSqliteDatabase, sql: string) => db.raw.prepare(sql).all();

async function nexusWithData() {
	const db = NodeSqliteDatabase.inMemory();
	const credentials = new InMemoryKeychain();
	credentials.token = 'ghp_secret';
	const nexus = unwrap(
		await createNexus({
			db,
			clock: new TestClock(at('2026-11-03T09:00:00Z'), day('2026-11-03')),
			ids: new SequentialIds(),
			credentials,
			graphql: new FetchGraphQLTransport('http://127.0.0.1:9/graphql', credentials),
			browser: new RecordingBrowser(),
			idle: new FixedIdle(),
			updates: new FixedUpdates()
		})
	);
	const task = unwrap(await nexus.tasks.create.execute({ title: 'Demo', priority: 'high', estimateMinutes: 60, dueDate: null }));
	unwrap(await nexus.planning.schedule.execute({ date: null, taskIds: [task.id.value] }));
	unwrap(await nexus.timer.start.execute({ taskId: task.id.value, note: null }));
	unwrap(await nexus.preferences.update.execute({ stopTimerOnClose: false }));
	unwrap(await nexus.appearance.setTheme.execute('dark'));
	return { db, credentials, nexus };
}

describe('Deleting all data', () => {
	it('empties tasks, time, plans and events, and removes the token from the keychain', async () => {
		const { db, credentials, nexus } = await nexusWithData();
		expect(rows(db, 'SELECT id FROM tasks')).toHaveLength(1);

		unwrap(await nexus.resetAllData.execute());

		for (const table of WIPED_TABLES) expect(rows(db, `SELECT * FROM ${table}`), table).toEqual([]);
		expect(rows(db, `SELECT rowid FROM tasks_fts WHERE tasks_fts MATCH 'Demo'`)).toEqual([]);
		expect(credentials.token).toBeNull();
		expect(unwrap(await nexus.tasks.inbox.execute()).tasks).toEqual([]);
	});

	it('settings go back to factory defaults, the same as in a new database', async () => {
		const { db, nexus } = await nexusWithData();
		unwrap(await nexus.resetAllData.execute());
		const fresh = NodeSqliteDatabase.inMemory();
		expect(rows(db, 'SELECT key, value FROM app_settings ORDER BY key')).toEqual(rows(fresh, 'SELECT key, value FROM app_settings ORDER BY key'));
		expect(unwrap(await nexus.appearance.theme.execute())).toBe('system');
		expect(unwrap(await nexus.preferences.get.execute()).stopTimerOnClose).toBe(true);
		// Today's plan opens again with the default capacity.
		expect(unwrap(await nexus.planning.dayView.execute(null)).tasks).toEqual([]);
	});

	it('the list of wiped tables covers the whole schema (a new table has to be added to it)', () => {
		const db = NodeSqliteDatabase.inMemory();
		expect([...WIPED_TABLES, 'app_settings'].sort()).toEqual(dataTables(db));
	});
});
