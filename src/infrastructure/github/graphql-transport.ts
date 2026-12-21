import type { AsyncResult } from '#core/shared/result';
import type { GitHubError } from '#core/application/ports/github';

/**
 * Sends a GraphQL query to GitHub with the keychain token and returns the JSON
 * body as is (`{ data, errors }`). On desktop Rust makes the call
 * (`github_graphql`), so the token never enters the webview.
 */
export interface GraphQLTransport {
	request(query: string, variables: Readonly<Record<string, unknown>>): AsyncResult<unknown, GitHubError>;
	/**
	 * REST call to the GitHub API (`/notifications…`) with the same token. Rust
	 * only lets notification calls through (`github_rest`). With no body (204)
	 * it returns `null`.
	 */
	rest(method: 'GET' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): AsyncResult<unknown, GitHubError>;
}
