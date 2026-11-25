import { err, ok, type AsyncResult } from '../../shared/result';
import { ValidationError, type StorageError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import type { GitHubAccount, GitHubConnectionStore } from '../ports/github-connection-store';
import type { GitHubError, GitHubPort } from '../ports/github';
import type { SecureCredentialPort } from '../ports/secure-credentials';

export type GitHubConnection =
	| { readonly status: 'connected'; readonly account: GitHubAccount }
	| { readonly status: 'disconnected' };

/**
 * Conecta la cuenta de GitHub: guarda el token en el llavero y lo valida
 * preguntando a GitHub quién es su dueño. Si GitHub lo rechaza, el token se
 * borra: nunca queda guardado un token que no funciona.
 */
export class ConnectGitHub {
	constructor(
		private readonly credentials: SecureCredentialPort,
		private readonly github: GitHubPort,
		private readonly store: GitHubConnectionStore,
		private readonly clock: ClockPort
	) {}

	async execute(rawToken: string): AsyncResult<GitHubAccount, ValidationError | StorageError | GitHubError> {
		const token = rawToken.trim();
		if (token.length === 0) return err(new ValidationError('githubToken', 'cannot be empty'));
		if (/\s/.test(token)) return err(new ValidationError('githubToken', 'cannot contain spaces'));

		const saved = await this.credentials.saveGitHubToken(token);
		if (saved.isErr()) return err(saved.error);

		const viewer = await this.github.viewer();
		if (viewer.isErr()) {
			const cleared = await this.credentials.clearGitHubToken();
			return err(cleared.isErr() ? cleared.error : viewer.error);
		}

		const account: GitHubAccount = { login: viewer.value.login, name: viewer.value.name, connectedAt: this.clock.now() };
		const stored = await this.store.save(account);
		return stored.isErr() ? err(stored.error) : ok(account);
	}
}

/** Olvida el token y la cuenta. Es idempotente. */
export class DisconnectGitHub {
	constructor(
		private readonly credentials: SecureCredentialPort,
		private readonly store: GitHubConnectionStore
	) {}

	async execute(): AsyncResult<void, StorageError> {
		const cleared = await this.credentials.clearGitHubToken();
		if (cleared.isErr()) return err(cleared.error);
		return this.store.clear();
	}
}

/**
 * Estado de la conexión sin llamar a GitHub (funciona offline). Solo cuenta
 * como conectada si hay token en el llavero y cuenta recordada.
 */
export class GetGitHubConnection {
	constructor(
		private readonly credentials: SecureCredentialPort,
		private readonly store: GitHubConnectionStore
	) {}

	async execute(): AsyncResult<GitHubConnection, StorageError> {
		const hasToken = await this.credentials.hasGitHubToken();
		if (hasToken.isErr()) return err(hasToken.error);
		if (!hasToken.value) return ok({ status: 'disconnected' });
		const account = await this.store.load();
		if (account.isErr()) return err(account.error);
		return ok(account.value === null ? { status: 'disconnected' } : { status: 'connected', account: account.value });
	}
}
