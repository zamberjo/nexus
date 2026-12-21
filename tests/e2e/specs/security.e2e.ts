import { browser, expect } from '@wdio/globals';
import { appReady } from '../support';

/**
 * Content Security Policy of the desktop webview. The webview can call Rust,
 * so a script injected through GitHub content must not run, while the app's
 * own inline theme script (hashed by Tauri at build time) still does.
 */
describe('Content Security Policy', () => {
	before(async () => {
		await appReady();
	});

	it("the app's own inline script runs: the theme is set before the first paint", async () => {
		const theme = await browser.execute(() => document.documentElement.dataset['theme']);
		expect(['light', 'dark']).toContain(theme);
	});

	it('an inline script injected into the page does not run', async () => {
		await browser.execute(() => {
			const script = document.createElement('script');
			script.textContent = "document.documentElement.dataset['cspProbe'] = 'ran';";
			document.body.append(script);
		});
		await browser.pause(300);
		expect(await browser.execute(() => document.documentElement.dataset['cspProbe'] ?? null)).toBeNull();
	});

	it('an inline event handler injected into the page does not run either', async () => {
		await browser.execute(() => {
			const image = document.createElement('img');
			image.setAttribute('onerror', "document.documentElement.dataset['cspHandler'] = 'ran'");
			image.src = 'data:,not-an-image';
			document.body.append(image);
		});
		await browser.pause(300);
		expect(await browser.execute(() => document.documentElement.dataset['cspHandler'] ?? null)).toBeNull();
	});
});
