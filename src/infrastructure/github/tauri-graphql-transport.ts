import { invoke as tauriInvoke } from '@tauri-apps/api/core';
import { err, ok, type AsyncResult } from '#core/shared/result';
import {
	GitHubApiError,
	GitHubAuthError,
	GitHubNotConnectedError,
	GitHubRateLimitError,
	NetworkError,
	StorageError
} from '#core/shared/errors';
import type { GitHubError } from '#core/application/ports/github';
import type { Invoke } from '../persistence/sqlite/tauri-sql-database';
import type { GraphQLTransport } from './graphql-transport';

/** `GraphQLTransport` sobre el comando `github_graphql` de `src-tauri/src/github.rs`. */
export class TauriGraphQLTransport implements GraphQLTransport {
	constructor(private readonly invoke: Invoke = tauriInvoke) {}

	async request(query: string, variables: Readonly<Record<string, unknown>>): AsyncResult<unknown, GitHubError> {
		try {
			return ok(await this.invoke<unknown>('github_graphql', { query, variables }));
		} catch (e) {
			return err(toGitHubError(e));
		}
	}

	async rest(method: 'GET' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): AsyncResult<unknown, GitHubError> {
		try {
			return ok(await this.invoke<unknown>('github_rest', { method, path, body: body ?? null }));
		} catch (e) {
			return err(toGitHubError(e));
		}
	}
}

/** Traduce el `GitHubError` serializado por Rust a los errores tipados del core. */
export function toGitHubError(e: unknown): GitHubError {
	const error = typeof e === 'object' && e !== null ? (e as Record<string, unknown>) : {};
	const message = typeof error['message'] === 'string' ? error['message'] : String(e);
	switch (error['kind']) {
		case 'notConnected':
			return new GitHubNotConnectedError();
		case 'auth':
			return new GitHubAuthError(message);
		case 'rateLimit':
			return new GitHubRateLimitError(message, typeof error['resetsAtEpochMs'] === 'number' ? error['resetsAtEpochMs'] : 0);
		case 'network':
			return new NetworkError(message);
		case 'storage':
			return new StorageError(message);
		case 'http':
			return new GitHubApiError(`HTTP ${String(error['status'])}: ${message}`);
		default:
			return new NetworkError(message);
	}
}
