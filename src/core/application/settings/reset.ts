import { err, type AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { LocalDataPort } from '../ports/local-data';
import type { SecureCredentialPort } from '../ports/secure-credentials';

/**
 * Borra todo lo guardado: tareas, tiempo, planes, Projects configurados,
 * preferencias y el token de GitHub del llavero. GitHub no se toca: lo que
 * ya se subió sigue allí.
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
