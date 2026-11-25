import { beforeEach, describe, expect, it } from 'vitest';
import { SqlitePlanningSettings } from '#infrastructure/settings/sqlite-planning-settings';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { unwrap, unwrapErr } from '../../support/fixtures';

let db: NodeSqliteDatabase;
let settings: SqlitePlanningSettings;

beforeEach(() => {
	db = NodeSqliteDatabase.inMemory();
	settings = new SqlitePlanningSettings(db);
});

const put = (key: string, value: string) => db.raw.prepare('UPDATE app_settings SET value = ? WHERE key = ?').run(value, key);

describe('Ajustes de planificación', () => {
	it('los valores sembrados por la migración son válidos', async () => {
		expect(unwrap(await settings.defaultCapacity()).available.minutes).toBe(360);
		expect(unwrap(await settings.autoScheduleConfig())).toEqual({
			preferredColumns: ['In Progress', 'Todo'],
			excludedColumns: ['Done'],
			unestimatedFallback: null
		});
	});

	it('la estimación por defecto para tareas sin estimar se lee como duración', async () => {
		put('planning.auto_schedule', '{"preferredColumns":[],"excludedColumns":[],"unestimatedFallbackMinutes":30}');
		expect(unwrap(await settings.autoScheduleConfig()).unestimatedFallback?.minutes).toBe(30);
	});

	it.each([
		['planning.default_capacity_minutes', '"seis horas"'],
		['planning.default_capacity_minutes', '2000'],
		['planning.auto_schedule', '{"preferredColumns":"Todo","excludedColumns":[],"unestimatedFallbackMinutes":null}'],
		['planning.auto_schedule', '{"preferredColumns":[],"excludedColumns":[],"unestimatedFallbackMinutes":-5}']
	])('un ajuste inválido (%s = %s) es un StorageError que dice cuál es', async (key, value) => {
		put(key, value);
		const error = key.endsWith('minutes') ? unwrapErr(await settings.defaultCapacity()) : unwrapErr(await settings.autoScheduleConfig());
		expect(error.kind).toBe('StorageError');
		expect(error.message).toContain(key);
	});

	it('un ajuste que falta es un StorageError', async () => {
		db.raw.exec(`DELETE FROM app_settings`);
		expect(unwrapErr(await settings.defaultCapacity()).message).toContain('missing');
	});
});
