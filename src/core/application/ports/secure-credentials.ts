import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/**
 * System keychain. The token can only be saved, deleted or checked for:
 * reading it is up to the adapter that talks to GitHub, so the token never
 * travels through the app.
 */
export interface SecureCredentialPort {
	saveGitHubToken(token: string): AsyncResult<void, StorageError>;
	clearGitHubToken(): AsyncResult<void, StorageError>;
	hasGitHubToken(): AsyncResult<boolean, StorageError>;
}
