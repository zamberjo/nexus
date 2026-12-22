import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Checks the initial migration against a real SQLite (the built-in `node:sqlite`).
 * The schema constraints mirror domain invariants as a second line of defence
 * against corrupt writes.
 */
const MIGRATION = readFileSync(
	join(import.meta.dirname, '../../../src/infrastructure/persistence/sqlite/migrations/0001_initial.sql'),
	'utf8'
);

let db: DatabaseSync;

beforeEach(() => {
	db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON');
	db.exec(MIGRATION);
});

const insertTask = (cols: Record<string, string | number | null>) => {
	const row = { title: 'x', created_at: 1, updated_at: 1, ...cols };
	const keys = Object.keys(row);
	db.prepare(`INSERT INTO tasks (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...Object.values(row));
};
const issueCols = (n: number, owner = 'acme', name = 'web') => ({
	gh_repo_owner: owner,
	gh_repo_name: name,
	gh_issue_number: n,
	gh_issue_node_id: `I_${owner}_${name}_${n}`
});

describe('Schema: GitHub link', () => {
	it('the issue fields are all set together or none', () => {
		expect(() => insertTask({ id: 't', gh_repo_owner: 'acme' })).toThrow(/CHECK/);
	});

	it('a Kanban column requires the issue to be a Project item', () => {
		expect(() => insertTask({ id: 't', ...issueCols(1), kanban_option_id: 'o', kanban_column_name: 'Todo' })).toThrow(/CHECK/);
		insertTask({ id: 't', ...issueCols(1), gh_project_item_id: 'PVTI_1', kanban_option_id: 'o', kanban_column_name: 'Todo' });
	});

	it('an issue (case-insensitive repo + number) is imported only once', () => {
		insertTask({ id: 'a', ...issueCols(42) });
		expect(() => insertTask({ id: 'b', ...issueCols(42, 'ACME', 'Web') })).toThrow(/UNIQUE/);
	});
});

describe('Schema: time tracking', () => {
	beforeEach(() => insertTask({ id: 't' }));
	const entry = (id: string, endedAt: number | null, source = 'timer') =>
		db
			.prepare('INSERT INTO time_entries (id, task_id, started_at, ended_at, source, created_at, updated_at) VALUES (?, ?, 10, ?, ?, 10, 10)')
			.run(id, 't', endedAt, source);

	it('there can be only one running timer in the whole app', () => {
		entry('e1', null);
		entry('e2', 20);
		expect(() => entry('e3', null)).toThrow(/UNIQUE/);
	});

	it('a manual entry is always closed and no range is negative', () => {
		expect(() => entry('m', null, 'manual')).toThrow(/CHECK/);
		expect(() => entry('neg', 5)).toThrow(/CHECK/);
	});
});

describe('Schema: full-text search', () => {
	it('finds by prefix and ignoring accents, and stays up to date on rename', () => {
		insertTask({ id: 't', title: 'Configuración del Kanban' });
		const search = (q: string) =>
			db.prepare('SELECT t.id FROM tasks_fts f JOIN tasks t ON t.rowid = f.rowid WHERE tasks_fts MATCH ?').all(q).map((r) => r.id);
		expect(search('configuracion')).toEqual(['t']);
		expect(search('kan*')).toEqual(['t']);
		db.exec(`UPDATE tasks SET title = 'Ajustes' WHERE id = 't'`);
		expect(search('configuracion')).toEqual([]);
		expect(search('ajustes')).toEqual(['t']);
	});
});

describe('Schema: sync Outbox', () => {
	const enqueue = (id: string, payload: string) =>
		db
			.prepare(
				`INSERT INTO sync_outbox (id, aggregate_type, aggregate_id, operation, payload, idempotency_key, coalesce_key, next_attempt_at, created_at, updated_at)
				 VALUES (?, 'Task', 't', 'set_time_spent', ?, ?, 't:time_spent', 0, 0, 0)
				 ON CONFLICT (coalesce_key) WHERE coalesce_key IS NOT NULL AND status IN ('pending', 'failed')
				 DO UPDATE SET payload = excluded.payload, idempotency_key = excluded.idempotency_key, updated_at = excluded.updated_at`
			)
			.run(id, payload, `key-${id}`);

	it('coalesce: several "last value wins" writes leave a single pending item', () => {
		enqueue('o1', '{"value":1}');
		enqueue('o2', '{"value":1.5}');
		expect(db.prepare('SELECT id, payload FROM sync_outbox').all()).toEqual([{ id: 'o1', payload: '{"value":1.5}' }]);
	});

	it('once completed, a new change opens another pending item', () => {
		enqueue('o1', '{"value":1}');
		db.exec(`UPDATE sync_outbox SET status = 'done', completed_at = 1 WHERE id = 'o1'`);
		enqueue('o2', '{"value":2}');
		expect(db.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(2);
	});

	it('rejects non-JSON payloads and inconsistent states', () => {
		expect(() => enqueue('bad', 'not json')).toThrow(/CHECK/);
		enqueue('o1', '{}');
		expect(() => db.exec(`UPDATE sync_outbox SET status = 'done' WHERE id = 'o1'`)).toThrow(/CHECK/);
	});
});

describe('Schema: workflow (0006)', () => {
	beforeEach(() => {
		const dir = join(import.meta.dirname, '../../../src/infrastructure/persistence/sqlite/migrations');
		for (const file of ['0002_project_import_filter.sql', '0003_time_sync_baseline.sql', '0004_task_remote_fields.sql', '0005_github_context.sql', '0006_project_workflow.sql']) {
			db.exec(readFileSync(join(dir, file), 'utf8'));
		}
		insertTask({ id: 't', ...issueCols(1) });
	});

	const reference = (closed: number | null) =>
		db.prepare(`INSERT OR REPLACE INTO task_remote_fields (task_id, status_option_id, estimate_minutes, issue_closed, synced_at) VALUES ('t', 'o', NULL, ?, 1)`).run(closed);

	it('the reference stores whether the issue was closed: 0, 1 or unknown', () => {
		for (const closed of [0, 1, null]) reference(closed);
		expect(() => reference(2)).toThrow(/CHECK/);
	});

	it('the workflow columns start empty in Projects that already existed', () => {
		const columns = (db.prepare(`SELECT name FROM pragma_table_info('github_project_configs')`).all() as { name: string }[]).map((c) => c.name);
		expect(columns).toEqual(expect.arrayContaining(['on_start_option_id', 'on_complete_option_id']));
	});
});

describe('Schema: Project priority (0007)', () => {
	beforeEach(() => {
		const dir = join(import.meta.dirname, '../../../src/infrastructure/persistence/sqlite/migrations');
		for (const file of ['0002_project_import_filter.sql', '0003_time_sync_baseline.sql', '0004_task_remote_fields.sql', '0005_github_context.sql', '0006_project_workflow.sql', '0007_project_priority.sql']) {
			db.exec(readFileSync(join(dir, file), 'utf8'));
		}
	});

	const config = (options: string) =>
		db
			.prepare(
				`INSERT INTO github_project_configs (id, owner_login, owner_type, project_number, project_node_id, title, status_field_id, created_at, updated_at, priority_options)
				 VALUES ('c', 'acme', 'organization', 1, 'PVT_1', 'P', 'F', 1, 1, ?)`
			)
			.run(options);

	it('the priority options are JSON and default to an empty list', () => {
		expect(() => config('no es json')).toThrow(/CHECK/);
		config('[{"optionId":"p0","name":"P0"}]');
		db.exec(`INSERT INTO github_project_configs (id, owner_login, owner_type, project_number, project_node_id, title, status_field_id, created_at, updated_at) VALUES ('d', 'acme', 'organization', 2, 'PVT_2', 'P', 'F', 1, 1)`);
		expect(db.prepare(`SELECT priority_options FROM github_project_configs WHERE id = 'd'`).get()).toEqual({ priority_options: '[]' });
	});
});

describe('Schema: reopen column (0011)', () => {
	it('Projects that already existed reopen into the column they use when the timer starts', () => {
		const dir = join(import.meta.dirname, '../../../src/infrastructure/persistence/sqlite/migrations');
		const migrations = readdirSync(dir).filter((f) => f > '0002' && f.endsWith('.sql')).sort();
		for (const file of migrations.filter((f) => f < '0011')) db.exec(readFileSync(join(dir, file), 'utf8'));
		const insert = db.prepare(
			`INSERT INTO github_project_configs (id, owner_login, owner_type, project_number, project_node_id, title, status_field_id, created_at, updated_at, on_start_option_id)
			 VALUES (?, 'acme', 'organization', ?, ?, 'P', 'F', 1, 1, ?)`
		);
		insert.run('with-rule', 1, 'PVT_1', 'opt_doing');
		insert.run('without', 2, 'PVT_2', null);
		db.exec(readFileSync(join(dir, migrations.find((f) => f.startsWith('0011'))!), 'utf8'));
		expect(db.prepare('SELECT id, on_reopen_option_id AS reopen FROM github_project_configs ORDER BY id DESC').all()).toEqual([
			{ id: 'without', reopen: null },
			{ id: 'with-rule', reopen: 'opt_doing' }
		]);
	});
});
