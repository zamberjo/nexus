import { describe, expect, it } from 'vitest';
import { GetLanguagePreference, GetThemePreference, SetLanguagePreference, SetThemePreference } from '#core/application/settings/appearance';
import { SqliteAppearanceSettings } from '#infrastructure/settings/sqlite-appearance-settings';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

describe('Interface theme', () => {
	it('follows the system until one is chosen; the choice is remembered', async () => {
		const app = testApp();
		const settings = new SqliteAppearanceSettings(app.db, app.clock);
		const get = new GetThemePreference(settings);
		const set = new SetThemePreference(settings);
		expect(unwrap(await get.execute())).toBe('system');
		unwrap(await set.execute('dark'));
		unwrap(await set.execute('light'));
		expect(unwrap(await get.execute())).toBe('light');
	});

	it('an unknown theme is a ValidationError', async () => {
		const app = testApp();
		const set = new SetThemePreference(new SqliteAppearanceSettings(app.db, app.clock));
		expect(unwrapErr(await set.execute('sepia')).kind).toBe('ValidationError');
	});
});

describe('Interface language', () => {
	it('follows the system until one is chosen, apart from the theme; an unknown one is a ValidationError', async () => {
		const app = testApp();
		const settings = new SqliteAppearanceSettings(app.db, app.clock);
		const get = new GetLanguagePreference(settings);
		const set = new SetLanguagePreference(settings);
		expect(unwrap(await get.execute())).toBe('system');
		unwrap(await set.execute('pt'));
		expect(unwrapErr(await set.execute('de')).kind).toBe('ValidationError');
		expect(unwrap(await get.execute())).toBe('pt');
		expect(unwrap(await new GetThemePreference(settings).execute())).toBe('system');
	});
});
