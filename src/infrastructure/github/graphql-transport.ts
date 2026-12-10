import type { AsyncResult } from '#core/shared/result';
import type { GitHubError } from '#core/application/ports/github';

/**
 * Envía una consulta GraphQL a GitHub con el token del llavero y devuelve el
 * cuerpo JSON tal cual (`{ data, errors }`). En escritorio la hace Rust
 * (`github_graphql`), de modo que el token nunca entra en la webview.
 */
export interface GraphQLTransport {
	request(query: string, variables: Readonly<Record<string, unknown>>): AsyncResult<unknown, GitHubError>;
	/**
	 * Llamada REST a la API de GitHub (`/notifications…`), con el mismo token.
	 * Rust solo deja pasar las de notificaciones (`github_rest`). Sin cuerpo
	 * (204), devuelve `null`.
	 */
	rest(method: 'GET' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): AsyncResult<unknown, GitHubError>;
}
