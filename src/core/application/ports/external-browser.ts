import type { AsyncResult } from '../../shared/result';
import type { BrowserOpenError } from '../../shared/errors';

/** Navegador del sistema, para abrir issues y PRs en GitHub. */
export interface ExternalBrowserPort {
	open(url: string): AsyncResult<void, BrowserOpenError>;
}
