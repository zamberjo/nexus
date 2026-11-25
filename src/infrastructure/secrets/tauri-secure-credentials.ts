import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { SecureCredentialPort } from '#core/application/ports/secure-credentials';
import type { Invoke } from '../persistence/sqlite/tauri-sql-database';

/** Llavero del sistema a través de los comandos `secrets_*` de `src-tauri/src/secrets.rs`. */
export class TauriSecureCredentials implements SecureCredentialPort {
	constructor(private readonly invoke: Invoke = tauriInvoke) {}

	saveGitHubToken(token: string): AsyncResult<void, StorageError> {
		return this.call<void>('secrets_set_github_token', { token });
	}

	clearGitHubToken(): AsyncResult<void, StorageError> {
		return this.call<void>('secrets_clear_github_token', {});
	}

	hasGitHubToken(): AsyncResult<boolean, StorageError> {
		return this.call<boolean>('secrets_has_github_token', {});
	}

	private async call<T>(command: string, args: Record<string, unknown>): AsyncResult<T, StorageError> {
		try {
			return ok(await this.invoke<T>(command, args));
		} catch (e) {
			const message = typeof e === 'object' && e !== null && 'message' in e ? String(e.message) : String(e);
			return err(new StorageError(message));
		}
	}
}
