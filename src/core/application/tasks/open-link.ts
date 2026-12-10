import type { AsyncResult } from '../../shared/result';
import type { BrowserOpenError } from '../../shared/errors';
import type { ExternalBrowserPort } from '../ports/external-browser';

/** Abre un enlace de GitHub (de una descripción o un comentario) en el navegador del sistema. */
export class OpenLink {
	constructor(private readonly browser: ExternalBrowserPort) {}

	execute(url: string): AsyncResult<void, BrowserOpenError> {
		return this.browser.open(url);
	}
}
