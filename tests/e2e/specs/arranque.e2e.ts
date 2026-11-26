import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { $, browser, expect } from '@wdio/globals';

/** Fecha civil local, igual que la calcula `SystemClock` en la app. */
function todayIso(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

describe('Arranque de la app', () => {
	it('abre su base de datos en disco y pinta el día de hoy pasando por el core', async () => {
		// La línea de estado es solo para lectores de pantalla: se lee su textContent.
		const expected = `hoy ${todayIso()} · 0 tareas · 6h de capacidad`;
		await browser.waitUntil(async () => String(await $('[data-testid="db-status"]').getProperty('textContent')) === expected, {
			timeoutMsg: `db-status never was "${expected}"`
		});
		await expect($('[data-testid="day-title"]')).toBeDisplayed();
	});

	it('la base de datos vive en el directorio aislado de este spec', () => {
		const dataDir = process.env['NEXUS_DATA_DIR'];
		expect(dataDir).toBeDefined();
		expect(existsSync(join(dataDir!, 'nexus.db'))).toBe(true);
	});
});
