import { err, ok, type AsyncResult } from '#core/shared/result';
import {
	GitHubApiError,
	GitHubAuthError,
	GitHubNotConnectedError,
	GitHubRateLimitError,
	NetworkError,
	type StorageError
} from '#core/shared/errors';
import type { GitHubError } from '#core/application/ports/github';
import type { SecureCredentialPort } from '#core/application/ports/secure-credentials';
import type { GraphQLTransport } from '#infrastructure/github/graphql-transport';

/**
 * In-memory keychain for Vitest (the real one needs D-Bus and is covered by the e2e suite).
 * `FetchGraphQLTransport` reads the token from here, just as Rust reads it from the keychain.
 */
export class InMemoryKeychain implements SecureCredentialPort {
	token: string | null = null;

	async saveGitHubToken(token: string): AsyncResult<void, StorageError> {
		this.token = token;
		return ok(undefined);
	}
	async clearGitHubToken(): AsyncResult<void, StorageError> {
		this.token = null;
		return ok(undefined);
	}
	async hasGitHubToken(): AsyncResult<boolean, StorageError> {
		return ok(this.token !== null);
	}
}

/** GraphQL transport over Node's `fetch` that maps HTTP statuses the same way as `src-tauri/src/github.rs`. */
export class FetchGraphQLTransport implements GraphQLTransport {
	constructor(
		private readonly url: string,
		private readonly keychain: InMemoryKeychain
	) {}

	async request(query: string, variables: Readonly<Record<string, unknown>>): AsyncResult<unknown, GitHubError> {
		if (this.keychain.token === null) return err(new GitHubNotConnectedError());
		let res: Response;
		try {
			res = await fetch(this.url, {
				method: 'POST',
				headers: { authorization: `bearer ${this.keychain.token}`, 'user-agent': 'nexus-test', 'content-type': 'application/json' },
				body: JSON.stringify({ query, variables })
			});
		} catch (e) {
			return err(new NetworkError(String(e)));
		}
		const body = (await res.json().catch(() => null)) as { message?: string } | null;
		const message = body?.message ?? '';
		if (res.ok) return body === null ? err(new GitHubApiError(`HTTP ${res.status}: GitHub returned an empty or invalid response`)) : ok(body);
		if (res.status === 401) return err(new GitHubAuthError(message));
		if (res.headers.get('x-ratelimit-remaining') === '0') {
			return err(new GitHubRateLimitError(message, Number(res.headers.get('x-ratelimit-reset')) * 1000));
		}
		return err(new GitHubApiError(`HTTP ${res.status}: ${message}`));
	}

	async rest(method: 'GET' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): AsyncResult<unknown, GitHubError> {
		if (this.keychain.token === null) return err(new GitHubNotConnectedError());
		let res: Response;
		try {
			res = await fetch(`${this.url.replace(/\/graphql$/, '')}${path}`, {
				method,
				headers: { authorization: `bearer ${this.keychain.token}`, 'user-agent': 'nexus-test', 'content-type': 'application/json' },
				...(body === undefined ? {} : { body: JSON.stringify(body) })
			});
		} catch (e) {
			return err(new NetworkError(String(e)));
		}
		if (res.status === 204 || res.status === 205) return ok(null);
		const json = (await res.json().catch(() => null)) as { message?: string } | null;
		if (res.ok) return ok(json);
		if (res.status === 401) return err(new GitHubAuthError(json?.message ?? ''));
		return err(new GitHubApiError(`HTTP ${res.status}: ${json?.message ?? ''}`));
	}
}
