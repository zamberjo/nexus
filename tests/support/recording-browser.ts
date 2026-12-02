import { ok, type AsyncResult } from '#core/shared/result';
import type { BrowserOpenError } from '#core/shared/errors';
import type { ExternalBrowserPort } from '#core/application/ports/external-browser';

/** Navegador que solo apunta lo que se le pide abrir (el real lo prueban los e2e). */
export class RecordingBrowser implements ExternalBrowserPort {
	readonly opened: string[] = [];

	async open(url: string): AsyncResult<void, BrowserOpenError> {
		this.opened.push(url);
		return ok(undefined);
	}
}
