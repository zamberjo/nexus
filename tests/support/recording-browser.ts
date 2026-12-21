import { ok, type AsyncResult } from '#core/shared/result';
import type { BrowserOpenError } from '#core/shared/errors';
import type { ExternalBrowserPort } from '#core/application/ports/external-browser';

/** Browser that only records what it is asked to open (the real one is covered by the e2e suite). */
export class RecordingBrowser implements ExternalBrowserPort {
	readonly opened: string[] = [];

	async open(url: string): AsyncResult<void, BrowserOpenError> {
		this.opened.push(url);
		return ok(undefined);
	}
}
