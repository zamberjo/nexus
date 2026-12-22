import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { $, browser, expect } from '@wdio/globals';

/** Local civil date, computed the same way as `SystemClock` in the app. */
function todayIso(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('App start-up', () => {
	it('opens its database on disk and renders today through the core', async () => {
		// The status line is for screen readers only: read its textContent.
		const expected = `hoy ${todayIso()} · 0 tareas · 6h de capacidad`;
		await browser.waitUntil(async () => String(await $('[data-testid="db-status"]').getProperty('textContent')) === expected, {
			timeoutMsg: `db-status never was "${expected}"`
		});
		await expect($('[data-testid="day-title"]')).toBeDisplayed();
	});

	it('the sidebar and the window icon show the Nexus logo', async () => {
		await expect($('[data-testid="sidebar-logo"]')).toBeDisplayed();
		const logo = await browser.execute(() => {
			const img = document.querySelector<HTMLImageElement>('[data-testid="sidebar-logo"]')!;
			return { loaded: img.complete && img.naturalWidth > 0, src: img.src, icon: document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href };
		});
		expect(logo.loaded).toBe(true);
		expect(logo.icon).toBe(logo.src);
	});

	it('the database lives in this spec\'s isolated directory', () => {
		const dataDir = process.env['NEXUS_DATA_DIR'];
		expect(dataDir).toBeDefined();
		expect(existsSync(join(dataDir!, 'nexus.db'))).toBe(true);
	});
});
