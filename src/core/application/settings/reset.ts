import { err, type AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { LocalDataPort } from '../ports/local-data';
import type { SecureCredentialPort } from '../ports/secure-credentials';

/**
 * Wipes everything stored locally: tasks, time, plans, configured projects,
 * preferences and the GitHub token in the keychain. GitHub is left alone:
 * whatever was already uploaded stays there.
 */
export class ResetAllData {
	constructor(
		private readonly data: LocalDataPort,
		private readonly credentials: SecureCredentialPort
	) {}

	async execute(): AsyncResult<void, StorageError> {
		const token = await this.credentials.clearGitHubToken();
		if (token.isErr()) return err(token.error);
		return this.data.wipe();
	}
}
