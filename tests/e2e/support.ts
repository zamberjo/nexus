import { $, browser } from '@wdio/globals';
import type { FakeGitHub } from '../support/fake-github';

/** GitHub falso de este spec (lo arranca `wdio.conf.ts` y la app apunta a él). */
export function fakeGitHub(): FakeGitHub {
	const github = (globalThis as { nexusFakeGitHub?: FakeGitHub }).nexusFakeGitHub;
	if (github === undefined) throw new Error('fake GitHub not started: run the spec through wdio.conf.ts');
	return github;
}

/** Elemento por `data-testid`. */
export const byTestId = (id: string) => $(`[data-testid="${id}"]`);

/** Recarga la webview: la app vuelve a leer todo de SQLite y del llavero. */
export async function reloadApp(): Promise<void> {
	await browser.refresh();
}
