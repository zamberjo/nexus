import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** System idle time (no mouse or keyboard), as reported by the desktop. */
export interface SystemIdlePort {
	/** Milliseconds without activity; `null` if this desktop doesn't report it. */
	idleMs(): AsyncResult<number | null, StorageError>;
}
