import { browser, expect } from '@wdio/globals';
import { KEY, appReady, blur, byTestId, openSettings, reloadApp } from '../support';

const dataTheme = () => browser.execute(() => document.documentElement.dataset['theme'] ?? '');
const background = () => browser.execute(() => getComputedStyle(document.body).backgroundColor);

/**
 * Appearance: the light or dark theme is chosen in Settings, applies to the
 * whole app through the design tokens and is remembered (SQLite); Ctrl+B
 * collapses the sidebar.
 */
describe('Theme and sidebar', () => {
	before(async () => {
		await appReady();
	});

	it('choosing Dark changes the colours of the whole app', async () => {
		await openSettings();
		await byTestId('theme-light').click();
		await browser.waitUntil(async () => (await dataTheme()) === 'light');
		const light = await background();
		await byTestId('theme-dark').click();
		await browser.waitUntil(async () => (await dataTheme()) === 'dark');
		await expect(byTestId('theme-dark')).toHaveAttribute('aria-pressed', 'true');
		expect(await background()).not.toBe(light);
		// The design's deep grey (#0F1218), never pure black.
		expect(await background()).toBe('rgb(15, 18, 24)');
	});

	it('the chosen theme survives a reload', async () => {
		await reloadApp();
		await browser.waitUntil(async () => (await dataTheme()) === 'dark');
		await expect(byTestId('theme-dark')).toHaveAttribute('aria-pressed', 'true');
	});

	it('switching back to Light from the palette', async () => {
		await blur();
		await browser.keys([KEY.ctrl, 'k']);
		await browser.keys('tema claro');
		await browser.keys(KEY.enter);
		await browser.waitUntil(async () => (await dataTheme()) === 'light');
		expect(await background()).toBe('rgb(243, 242, 238)');
	});

	it('Ctrl+B collapses and expands the sidebar', async () => {
		await expect(byTestId('sidebar')).toHaveAttribute('data-collapsed', 'false');
		await blur();
		await browser.keys([KEY.ctrl, 'b']);
		await expect(byTestId('sidebar')).toHaveAttribute('data-collapsed', 'true');
		await expect(byTestId('nav-home')).toBeDisplayed();
		await byTestId('sidebar-toggle').click();
		await expect(byTestId('sidebar')).toHaveAttribute('data-collapsed', 'false');
	});
});
