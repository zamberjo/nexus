import { describe, expect, it } from 'vitest';
import { densityFor } from '#core/application/ports/user-preferences';
import { GetPreferences, UpdatePreferences } from '#core/application/settings/preferences';
import { SqliteUserPreferences } from '#infrastructure/settings/sqlite-user-preferences';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

function preferences() {
	const app = testApp();
	const store = new SqliteUserPreferences(app.db, app.clock);
	return { app, get: new GetPreferences(store), update: new UpdatePreferences(store) };
}

describe('User preferences', () => {
	it('with nothing saved: 1h, 2h, 4h, 6h and 8h, stop on close and ask after 10 idle minutes', async () => {
		expect(unwrap(await preferences().get.execute())).toEqual({
			estimatePresetsMinutes: [60, 120, 240, 360, 480],
			stopTimerOnClose: true,
			idleAfterMinutes: 10,
			showExcludedColumns: false,
			hideOthersDrafts: false,
			notifyUrgent: true,
			notifyDescriptions: true,
			density: 'compact',
			densityPerView: true,
			viewDensities: {}
		});
	});

	it('changing one preference keeps the others and is remembered', async () => {
		const { get, update } = preferences();
		unwrap(await update.execute({ stopTimerOnClose: false }));
		unwrap(await update.execute({ idleAfterMinutes: null }));
		expect(unwrap(await get.execute())).toEqual({ estimatePresetsMinutes: [60, 120, 240, 360, 480], stopTimerOnClose: false, idleAfterMinutes: null, showExcludedColumns: false, hideOthersDrafts: false, notifyUrgent: true, notifyDescriptions: true, density: 'compact', densityPerView: true, viewDensities: {} });
	});

	it('estimates are saved sorted and without duplicates', async () => {
		const { get, update } = preferences();
		unwrap(await update.execute({ estimatePresetsMinutes: [240, 30, 90, 30] }));
		expect(unwrap(await get.execute()).estimatePresetsMinutes).toEqual([30, 90, 240]);
	});

	it('rejects empty estimates, over 24 hours, non-integer ones or more than eight', async () => {
		const { get, update } = preferences();
		for (const presets of [[], [1441], [30.5], [0], [1, 2, 3, 4, 5, 6, 7, 8, 9]]) {
			expect(unwrapErr(await update.execute({ estimatePresetsMinutes: presets })).kind).toBe('ValidationError');
		}
		expect(unwrap(await get.execute()).estimatePresetsMinutes).toEqual([60, 120, 240, 360, 480]);
	});

	it('idle time goes from 1 to 240 minutes, or null to never ask', async () => {
		const { update } = preferences();
		expect(unwrapErr(await update.execute({ idleAfterMinutes: 0 })).kind).toBe('ValidationError');
		expect(unwrapErr(await update.execute({ idleAfterMinutes: 241 })).kind).toBe('ValidationError');
		expect(unwrap(await update.execute({ idleAfterMinutes: 5 })).idleAfterMinutes).toBe(5);
	});

	it('a field saved with the wrong type is read with its default value', async () => {
		const { app, get } = preferences();
		unwrap(await app.db.transaction([{ sql: `INSERT INTO app_settings (key, value, updated_at) VALUES ('ui.preferences', ?, 0)`, params: ['{"stopTimerOnClose":"si","idleAfterMinutes":15}'] }]));
		expect(unwrap(await get.execute())).toEqual({ estimatePresetsMinutes: [60, 120, 240, 360, 480], stopTimerOnClose: true, idleAfterMinutes: 15, showExcludedColumns: false, hideOthersDrafts: false, notifyUrgent: true, notifyDescriptions: true, density: 'compact', densityPerView: true, viewDensities: {} });
	});

	describe('list density', () => {
		it('per view: each list remembers its own and the rest use the general one', async () => {
			const { update } = preferences();
			const saved = unwrap(await update.execute({ viewDensities: { today: 'comfortable' } }));
			expect(densityFor(saved, 'today')).toBe('comfortable');
			expect(densityFor(saved, 'inbox')).toBe('compact');
		});

		it('without per-view memory, all use the general one even if they have their own saved', async () => {
			const { update } = preferences();
			unwrap(await update.execute({ viewDensities: { today: 'compact' } }));
			const saved = unwrap(await update.execute({ densityPerView: false, density: 'comfortable' }));
			expect(densityFor(saved, 'today')).toBe('comfortable');
			expect(densityFor(saved, 'github')).toBe('comfortable');
		});

		it('rejects a density or a list that does not exist', async () => {
			const { update } = preferences();
			expect(unwrapErr(await update.execute({ density: 'enorme' as never })).kind).toBe('ValidationError');
			expect(unwrapErr(await update.execute({ viewDensities: { kanban: 'compact' } as never })).kind).toBe('ValidationError');
		});

		it('saved values that cannot be understood are discarded on read', async () => {
			const { app, get } = preferences();
			unwrap(
				await app.db.transaction([
					{ sql: `INSERT INTO app_settings (key, value, updated_at) VALUES ('ui.preferences', ?, 0)`, params: ['{"density":"x","viewDensities":{"today":"comfortable","otra":"compact","inbox":3}}'] }
				])
			);
			const read = unwrap(await get.execute());
			expect(read.density).toBe('compact');
			expect(read.viewDensities).toEqual({ today: 'comfortable' });
		});
	});
});
