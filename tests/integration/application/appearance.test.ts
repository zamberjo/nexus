import { describe, expect, it } from 'vitest';
import { GetThemePreference, SetThemePreference } from '#core/application/settings/appearance';
import { SqliteAppearanceSettings } from '#infrastructure/settings/sqlite-appearance-settings';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

describe('Tema de la interfaz', () => {
	it('sin elegir, sigue al sistema; lo elegido se recuerda', async () => {
		const app = testApp();
		const settings = new SqliteAppearanceSettings(app.db, app.clock);
		const get = new GetThemePreference(settings);
		const set = new SetThemePreference(settings);
		expect(unwrap(await get.execute())).toBe('system');
		unwrap(await set.execute('dark'));
		unwrap(await set.execute('light'));
		expect(unwrap(await get.execute())).toBe('light');
	});

	it('un tema desconocido es ValidationError', async () => {
		const app = testApp();
		const set = new SetThemePreference(new SqliteAppearanceSettings(app.db, app.clock));
		expect(unwrapErr(await set.execute('sepia')).kind).toBe('ValidationError');
	});
});
