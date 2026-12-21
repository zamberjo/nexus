import type { AsyncResult } from '../../shared/result';
import type { BrowserOpenError } from '../../shared/errors';

/** System browser, used to open issues and PRs on GitHub. */
export interface ExternalBrowserPort {
	open(url: string): AsyncResult<void, BrowserOpenError>;
}
