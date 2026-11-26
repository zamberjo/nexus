import { browser, expect } from '@wdio/globals';
import { KEY, appReady, blur, byTestId, openSettings, reloadApp } from '../support';

const dataTheme = () => browser.execute(() => document.documentElement.dataset['theme'] ?? '');
const background = () => browser.execute(() => getComputedStyle(document.body).backgroundColor);

/**
 * Aspecto: el tema claro u oscuro se elige en Ajustes, se aplica a toda la
 * app con los tokens del diseño y se recuerda (SQLite); la barra lateral se
 * colapsa con Ctrl+B.
 */
describe('Tema y barra lateral', () => {
	before(async () => {
		await appReady();
	});

	it('elegir Oscuro cambia los colores de toda la app', async () => {
		await openSettings();
		await byTestId('theme-light').click();
		await browser.waitUntil(async () => (await dataTheme()) === 'light');
		const light = await background();
		await byTestId('theme-dark').click();
		await browser.waitUntil(async () => (await dataTheme()) === 'dark');
		await expect(byTestId('theme-dark')).toHaveAttribute('aria-pressed', 'true');
		expect(await background()).not.toBe(light);
		// Gris profundo del diseño (#0F1218), nunca negro puro.
		expect(await background()).toBe('rgb(15, 18, 24)');
	});

	it('el tema elegido se mantiene al recargar', async () => {
		await reloadApp();
		await browser.waitUntil(async () => (await dataTheme()) === 'dark');
		await expect(byTestId('theme-dark')).toHaveAttribute('aria-pressed', 'true');
	});

	it('volver a Claro desde la paleta', async () => {
		await blur();
		await browser.keys([KEY.ctrl, 'k']);
		await browser.keys('tema claro');
		await browser.keys(KEY.enter);
		await browser.waitUntil(async () => (await dataTheme()) === 'light');
		expect(await background()).toBe('rgb(243, 242, 238)');
	});

	it('Ctrl+B colapsa y expande la barra lateral', async () => {
		await expect(byTestId('sidebar')).toHaveAttribute('data-collapsed', 'false');
		await blur();
		await browser.keys([KEY.ctrl, 'b']);
		await expect(byTestId('sidebar')).toHaveAttribute('data-collapsed', 'true');
		await expect(byTestId('nav-home')).toBeDisplayed();
		await byTestId('sidebar-toggle').click();
		await expect(byTestId('sidebar')).toHaveAttribute('data-collapsed', 'false');
	});
});
