import { describe, expect, it } from 'vitest';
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
			showExcludedColumns: false
		});
	});

	it('cambiar una preferencia conserva las demás y se recuerda', async () => {
		const { get, update } = preferences();
		unwrap(await update.execute({ stopTimerOnClose: false }));
		unwrap(await update.execute({ idleAfterMinutes: null }));
		expect(unwrap(await get.execute())).toEqual({ estimatePresetsMinutes: [60, 120, 240, 360, 480], stopTimerOnClose: false, idleAfterMinutes: null, showExcludedColumns: false });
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
		expect(unwrap(await get.execute())).toEqual({ estimatePresetsMinutes: [60, 120, 240, 360, 480], stopTimerOnClose: true, idleAfterMinutes: 15, showExcludedColumns: false });
	});
});
