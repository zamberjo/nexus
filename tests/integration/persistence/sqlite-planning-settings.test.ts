import { beforeEach, describe, expect, it } from 'vitest';
import { SqlitePlanningSettings } from '#infrastructure/settings/sqlite-planning-settings';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { at, day, FixedClock, unwrap, unwrapErr } from '../../support/fixtures';

let db: NodeSqliteDatabase;
let settings: SqlitePlanningSettings;

beforeEach(() => {
	db = NodeSqliteDatabase.inMemory();
	settings = new SqlitePlanningSettings(db, new FixedClock(at('2026-11-03T09:00:00Z'), day('2026-11-03')));
});

const put = (key: string, value: string) => db.raw.prepare('UPDATE app_settings SET value = ? WHERE key = ?').run(value, key);

describe('Planning settings', () => {
	it('the values seeded by the migration are valid', async () => {
		expect(unwrap(await settings.defaultCapacity()).available.minutes).toBe(360);
		expect(unwrap(await settings.autoScheduleConfig())).toEqual({
			preferredColumns: ['In Progress', 'Todo'],
			excludedColumns: ['Done'],
			unestimatedFallback: null
		});
	});

	it('the default estimate for unestimated tasks is read as a duration', async () => {
		put('planning.auto_schedule', '{"preferredColumns":[],"excludedColumns":[],"unestimatedFallbackMinutes":30}');
		expect(unwrap(await settings.autoScheduleConfig()).unestimatedFallback?.minutes).toBe(30);
	});

	it.each([
		['planning.default_capacity_minutes', '"seis horas"'],
		['planning.default_capacity_minutes', '2000'],
		['planning.auto_schedule', '{"preferredColumns":"Todo","excludedColumns":[],"unestimatedFallbackMinutes":null}'],
		['planning.auto_schedule', '{"preferredColumns":[],"excludedColumns":[],"unestimatedFallbackMinutes":-5}']
	])('an invalid setting (%s = %s) is a StorageError that names it', async (key, value) => {
		put(key, value);
		const error = key.endsWith('minutes') ? unwrapErr(await settings.defaultCapacity()) : unwrapErr(await settings.autoScheduleConfig());
		expect(error.kind).toBe('StorageError');
		expect(error.message).toContain(key);
	});

	it('a missing setting is a StorageError', async () => {
		db.raw.exec(`DELETE FROM app_settings`);
		expect(unwrapErr(await settings.defaultCapacity()).message).toContain('missing');
	});
});
