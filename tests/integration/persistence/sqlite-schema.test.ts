import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';

/**
 * Valida la migración inicial contra un SQLite real (el `node:sqlite` integrado).
 * Las restricciones del esquema replican invariantes del dominio como segunda
 * línea de defensa frente a escrituras corruptas.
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

describe('Esquema: vínculo con GitHub', () => {
	it('los campos de issue van todos juntos o ninguno', () => {
		expect(() => insertTask({ id: 't', gh_repo_owner: 'acme' })).toThrow(/CHECK/);
	});

	it('una columna de Kanban exige que la issue sea item de un Project', () => {
		expect(() => insertTask({ id: 't', ...issueCols(1), kanban_option_id: 'o', kanban_column_name: 'Todo' })).toThrow(/CHECK/);
		insertTask({ id: 't', ...issueCols(1), gh_project_item_id: 'PVTI_1', kanban_option_id: 'o', kanban_column_name: 'Todo' });
	});

	it('una issue (repo sin distinguir mayúsculas + número) solo se importa una vez', () => {
		insertTask({ id: 'a', ...issueCols(42) });
		expect(() => insertTask({ id: 'b', ...issueCols(42, 'ACME', 'Web') })).toThrow(/UNIQUE/);
	});
});

describe('Esquema: time tracking', () => {
	beforeEach(() => insertTask({ id: 't' }));
	const entry = (id: string, endedAt: number | null, source = 'timer') =>
		db
			.prepare('INSERT INTO time_entries (id, task_id, started_at, ended_at, source, created_at, updated_at) VALUES (?, ?, 10, ?, ?, 10, 10)')
			.run(id, 't', endedAt, source);

	it('solo puede haber un cronómetro en marcha en toda la app', () => {
		entry('e1', null);
		entry('e2', 20);
		expect(() => entry('e3', null)).toThrow(/UNIQUE/);
	});

	it('una entrada manual siempre está cerrada y ningún rango es negativo', () => {
		expect(() => entry('m', null, 'manual')).toThrow(/CHECK/);
		expect(() => entry('neg', 5)).toThrow(/CHECK/);
	});
});

describe('Esquema: búsqueda full-text', () => {
	it('encuentra por prefijo y sin tildes, y se mantiene al renombrar', () => {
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

describe('Esquema: Outbox de sincronización', () => {
	const enqueue = (id: string, payload: string) =>
		db
			.prepare(
				`INSERT INTO sync_outbox (id, aggregate_type, aggregate_id, operation, payload, idempotency_key, coalesce_key, next_attempt_at, created_at, updated_at)
				 VALUES (?, 'Task', 't', 'set_time_spent', ?, ?, 't:time_spent', 0, 0, 0)
				 ON CONFLICT (coalesce_key) WHERE coalesce_key IS NOT NULL AND status IN ('pending', 'failed')
				 DO UPDATE SET payload = excluded.payload, idempotency_key = excluded.idempotency_key, updated_at = excluded.updated_at`
			)
			.run(id, payload, `key-${id}`);

	it('coalesce: varias escrituras "último valor gana" dejan un único item pendiente', () => {
		enqueue('o1', '{"value":1}');
		enqueue('o2', '{"value":1.5}');
		expect(db.prepare('SELECT id, payload FROM sync_outbox').all()).toEqual([{ id: 'o1', payload: '{"value":1.5}' }]);
	});

	it('tras completarse, un nuevo cambio abre otro item pendiente', () => {
		enqueue('o1', '{"value":1}');
		db.exec(`UPDATE sync_outbox SET status = 'done', completed_at = 1 WHERE id = 'o1'`);
		enqueue('o2', '{"value":2}');
		expect(db.prepare('SELECT count(*) AS n FROM sync_outbox').get()?.n).toBe(2);
	});

	it('rechaza payloads que no son JSON y estados incoherentes', () => {
		expect(() => enqueue('bad', 'not json')).toThrow(/CHECK/);
		enqueue('o1', '{}');
		expect(() => db.exec(`UPDATE sync_outbox SET status = 'done' WHERE id = 'o1'`)).toThrow(/CHECK/);
	});
});

describe('Esquema: flujo de trabajo (0006)', () => {
	beforeEach(() => {
		const dir = join(import.meta.dirname, '../../../src/infrastructure/persistence/sqlite/migrations');
		for (const file of ['0002_project_import_filter.sql', '0003_time_sync_baseline.sql', '0004_task_remote_fields.sql', '0005_github_context.sql', '0006_project_workflow.sql']) {
			db.exec(readFileSync(join(dir, file), 'utf8'));
		}
		insertTask({ id: 't', ...issueCols(1) });
	});

	const reference = (closed: number | null) =>
		db.prepare(`INSERT OR REPLACE INTO task_remote_fields (task_id, status_option_id, estimate_minutes, issue_closed, synced_at) VALUES ('t', 'o', NULL, ?, 1)`).run(closed);

	it('la referencia guarda si la issue estaba cerrada: 0, 1 o no se sabe', () => {
		for (const closed of [0, 1, null]) reference(closed);
		expect(() => reference(2)).toThrow(/CHECK/);
	});

	it('las columnas del flujo de trabajo empiezan vacías en los Projects que ya existían', () => {
		const columns = (db.prepare(`SELECT name FROM pragma_table_info('github_project_configs')`).all() as { name: string }[]).map((c) => c.name);
		expect(columns).toEqual(expect.arrayContaining(['on_start_option_id', 'on_complete_option_id']));
	});
});

describe('Esquema: prioridad del Project (0007)', () => {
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

	it('las opciones de prioridad son JSON y por defecto una lista vacía', () => {
		expect(() => config('no es json')).toThrow(/CHECK/);
		config('[{"optionId":"p0","name":"P0"}]');
		db.exec(`INSERT INTO github_project_configs (id, owner_login, owner_type, project_number, project_node_id, title, status_field_id, created_at, updated_at) VALUES ('d', 'acme', 'organization', 2, 'PVT_2', 'P', 'F', 1, 1)`);
		expect(db.prepare(`SELECT priority_options FROM github_project_configs WHERE id = 'd'`).get()).toEqual({ priority_options: '[]' });
	});
});
