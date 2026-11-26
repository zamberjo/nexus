import { $, browser, expect } from '@wdio/globals';
import type { FakeGitHub } from '../support/fake-github';

/** GitHub falso de este spec (lo arranca `wdio.conf.ts` y la app apunta a él). */
export function fakeGitHub(): FakeGitHub {
	const github = (globalThis as { nexusFakeGitHub?: FakeGitHub }).nexusFakeGitHub;
	if (github === undefined) throw new Error('fake GitHub not started: run the spec through wdio.conf.ts');
	return github;
}

/** Elemento por `data-testid`. */
export const byTestId = (id: string) => $(`[data-testid="${id}"]`);

/** Operaciones que lanza una sincronización (automática o manual). */
const SYNC_OPERATIONS = new Set(['ProjectItems', 'SetItemNumber', 'SetItemSingleSelect', 'ClearItemField']);

/** Peticiones a GitHub desde `from` que no son de sincronización (p. ej. volver a pedir el viewer). */
export function nonSyncRequestsSince(from: number) {
	return fakeGitHub()
		.requests.slice(from)
		.filter((r) => !SYNC_OPERATIONS.has(r.operation ?? ''));
}

/**
 * Va a Ajustes desde la pantalla principal. Antes espera a que esta haya
 * cargado (la línea de estado ya dice "hoy …"): un clic mientras SvelteKit
 * aún arranca su enrutador se pierde, y al abrir la app también arranca la
 * sincronización automática, que lo retrasa.
 */
export async function openSettings(): Promise<void> {
	await expect(byTestId('db-status')).toHaveText(expect.stringContaining('hoy '));
	await byTestId('nav-settings').click();
	await browser.waitUntil(async () => (await browser.getUrl()).endsWith('/settings'), {
		timeoutMsg: 'the settings screen did not open'
	});
}

/**
 * Va a Ajustes y conecta la cuenta con `token` (que el spec habrá aceptado en
 * el GitHub falso). Espera a que el formulario se vea antes de escribir: al
 * arrancar, la sincronización automática compite con la carga de Ajustes.
 */
export async function connectGitHub(token: string): Promise<void> {
	await openSettings();
	await expect(byTestId('github-token-input')).toBeDisplayed();
	await byTestId('github-token-input').setValue(token);
	await byTestId('github-connect').click();
	await expect(byTestId('github-account')).toBeDisplayed();
}

/** Recarga la webview: la app vuelve a leer todo de SQLite y del llavero. */
export async function reloadApp(): Promise<void> {
	await browser.refresh();
}
