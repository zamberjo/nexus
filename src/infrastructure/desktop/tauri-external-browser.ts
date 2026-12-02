import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { err, ok, type AsyncResult } from '#core/shared/result';
import { BrowserOpenError } from '#core/shared/errors';
import type { ExternalBrowserPort } from '#core/application/ports/external-browser';
import type { Invoke } from '../persistence/sqlite/tauri-sql-database';

/** Navegador del sistema a través del comando `open_in_browser` de `src-tauri/src/browser.rs`. */
export class TauriExternalBrowser implements ExternalBrowserPort {
	constructor(private readonly invoke: Invoke = tauriInvoke) {}

	async open(url: string): AsyncResult<void, BrowserOpenError> {
		try {
			await this.invoke<void>('open_in_browser', { url });
			return ok(undefined);
		} catch (e) {
			return err(new BrowserOpenError(String(e)));
		}
	}
}
