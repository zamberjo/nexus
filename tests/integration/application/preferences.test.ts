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

describe('Preferencias de uso', () => {
	it('sin nada guardado: 1h, 2h, 4h, 6h y 8h, parar al cerrar y preguntar tras 10 minutos sin actividad', async () => {
		expect(unwrap(await preferences().get.execute())).toEqual({
			estimatePresetsMinutes: [60, 120, 240, 360, 480],
			stopTimerOnClose: true,
			idleAfterMinutes: 10,
			showExcludedColumns: false,
			density: 'compact',
			densityPerView: true,
			viewDensities: {}
		});
	});

	it('cambiar una preferencia conserva las demás y se recuerda', async () => {
		const { get, update } = preferences();
		unwrap(await update.execute({ stopTimerOnClose: false }));
		unwrap(await update.execute({ idleAfterMinutes: null }));
		expect(unwrap(await get.execute())).toEqual({ estimatePresetsMinutes: [60, 120, 240, 360, 480], stopTimerOnClose: false, idleAfterMinutes: null, showExcludedColumns: false, density: 'compact', densityPerView: true, viewDensities: {} });
	});

	it('las estimaciones se guardan ordenadas y sin repetir', async () => {
		const { get, update } = preferences();
		unwrap(await update.execute({ estimatePresetsMinutes: [240, 30, 90, 30] }));
		expect(unwrap(await get.execute()).estimatePresetsMinutes).toEqual([30, 90, 240]);
	});

	it('rechaza estimaciones vacías, de más de 24 horas, no enteras o más de ocho', async () => {
		const { get, update } = preferences();
		for (const presets of [[], [1441], [30.5], [0], [1, 2, 3, 4, 5, 6, 7, 8, 9]]) {
			expect(unwrapErr(await update.execute({ estimatePresetsMinutes: presets })).kind).toBe('ValidationError');
		}
		expect(unwrap(await get.execute()).estimatePresetsMinutes).toEqual([60, 120, 240, 360, 480]);
	});

	it('la inactividad va de 1 a 240 minutos, o null para no preguntar', async () => {
		const { update } = preferences();
		expect(unwrapErr(await update.execute({ idleAfterMinutes: 0 })).kind).toBe('ValidationError');
		expect(unwrapErr(await update.execute({ idleAfterMinutes: 241 })).kind).toBe('ValidationError');
		expect(unwrap(await update.execute({ idleAfterMinutes: 5 })).idleAfterMinutes).toBe(5);
	});

	it('un campo guardado con un tipo que no toca se lee con su valor por defecto', async () => {
		const { app, get } = preferences();
		unwrap(await app.db.transaction([{ sql: `INSERT INTO app_settings (key, value, updated_at) VALUES ('ui.preferences', ?, 0)`, params: ['{"stopTimerOnClose":"si","idleAfterMinutes":15}'] }]));
		expect(unwrap(await get.execute())).toEqual({ estimatePresetsMinutes: [60, 120, 240, 360, 480], stopTimerOnClose: true, idleAfterMinutes: 15, showExcludedColumns: false, density: 'compact', densityPerView: true, viewDensities: {} });
	});

	describe('densidad de las listas', () => {
		it('por vista: cada lista recuerda la suya y las demás usan la general', async () => {
			const { update } = preferences();
			const saved = unwrap(await update.execute({ viewDensities: { today: 'comfortable' } }));
			expect(densityFor(saved, 'today')).toBe('comfortable');
			expect(densityFor(saved, 'inbox')).toBe('compact');
		});

		it('sin recordar por vista, todas usan la general aunque tengan la suya guardada', async () => {
			const { update } = preferences();
			unwrap(await update.execute({ viewDensities: { today: 'compact' } }));
			const saved = unwrap(await update.execute({ densityPerView: false, density: 'comfortable' }));
			expect(densityFor(saved, 'today')).toBe('comfortable');
			expect(densityFor(saved, 'github')).toBe('comfortable');
		});

		it('rechaza una densidad o una lista que no existen', async () => {
			const { update } = preferences();
			expect(unwrapErr(await update.execute({ density: 'enorme' as never })).kind).toBe('ValidationError');
			expect(unwrapErr(await update.execute({ viewDensities: { kanban: 'compact' } as never })).kind).toBe('ValidationError');
		});

		it('lo guardado que no se entiende se descarta al leer', async () => {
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
