import { err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { GitHubApiError } from '#core/shared/errors';
import type { GitHubError, GitHubPort, GitHubViewer } from '#core/application/ports/github';
import type { GraphQLTransport } from './graphql-transport';

const VIEWER_QUERY = `query Viewer {
  viewer { login name }
}`;

/** `GitHubPort` sobre la API GraphQL v4. Valida la forma de cada respuesta. */
export class GraphQLGitHubAdapter implements GitHubPort {
	constructor(private readonly transport: GraphQLTransport) {}

	async viewer(): AsyncResult<GitHubViewer, GitHubError> {
		const body = await this.transport.request(VIEWER_QUERY, {});
		return body.andThen(dataOf).andThen((data) => {
			const viewer = field(data, 'viewer');
			const login = field(viewer, 'login');
			const name = field(viewer, 'name');
			if (typeof login !== 'string' || (name !== null && typeof name !== 'string')) {
				return err(new GitHubApiError('unexpected viewer shape'));
			}
			return ok({ login, name });
		});
	}
}

/** Extrae `data` de una respuesta GraphQL o convierte su lista `errors` en `GitHubApiError`. */
function dataOf(body: unknown): Result<unknown, GitHubError> {
	const errors = field(body, 'errors');
	if (Array.isArray(errors) && errors.length > 0) {
		const messages = errors.map((e) => field(e, 'message')).filter((m) => typeof m === 'string');
		return err(new GitHubApiError(messages.join('; ') || 'GraphQL error'));
	}
	const data = field(body, 'data');
	return data === undefined || data === null ? err(new GitHubApiError('response without data')) : ok(data);
}

function field(value: unknown, key: string): unknown {
	return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}
