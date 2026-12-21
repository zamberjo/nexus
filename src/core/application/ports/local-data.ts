import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** All data the app stores on this machine (outside the keychain). */
export interface LocalDataPort {
	/** Wipes everything and leaves the app as freshly installed. */
	wipe(): AsyncResult<void, StorageError>;
}
