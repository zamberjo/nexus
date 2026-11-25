import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/**
 * Llavero del sistema. Solo se puede guardar, borrar o preguntar por el token:
 * leerlo es cosa del adaptador que habla con GitHub, así el token no circula
 * por la aplicación.
 */
export interface SecureCredentialPort {
	saveGitHubToken(token: string): AsyncResult<void, StorageError>;
	clearGitHubToken(): AsyncResult<void, StorageError>;
	hasGitHubToken(): AsyncResult<boolean, StorageError>;
}
