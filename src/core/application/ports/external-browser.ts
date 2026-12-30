import type { AsyncResult } from '../../shared/result';
import type { BrowserOpenError } from '../../shared/errors';

/** System browser, for issues, PRs and links in their text. Only http(s). */
export interface ExternalBrowserPort {
	open(url: string): AsyncResult<void, BrowserOpenError>;
}
