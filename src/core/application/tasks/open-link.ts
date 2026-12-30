import type { AsyncResult } from '../../shared/result';
import type { BrowserOpenError } from '../../shared/errors';
import type { ExternalBrowserPort } from '../ports/external-browser';

/** Opens a web link (e.g. from an issue body or comment) in the system browser. */
export class OpenLink {
	constructor(private readonly browser: ExternalBrowserPort) {}

	execute(url: string): AsyncResult<void, BrowserOpenError> {
		return this.browser.open(url);
	}
}
