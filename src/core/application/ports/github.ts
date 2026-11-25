import type { AsyncResult } from '../../shared/result';
import type {
	GitHubApiError,
	GitHubAuthError,
	GitHubNotConnectedError,
	GitHubRateLimitError,
	NetworkError,
	StorageError
} from '../../shared/errors';

/** Cualquier fallo al hablar con GitHub. `StorageError`: no se pudo leer el token del llavero. */
export type GitHubError =
	| NetworkError
	| GitHubRateLimitError
	| GitHubAuthError
	| GitHubNotConnectedError
	| GitHubApiError
	| StorageError;

/** Usuario dueño del token. */
export interface GitHubViewer {
	readonly login: string;
	readonly name: string | null;
}

/** Puerto hacia GitHub. Crecerá con Projects v2, issues y PRs. */
export interface GitHubPort {
	viewer(): AsyncResult<GitHubViewer, GitHubError>;
}
