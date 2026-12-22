/**
 * Typed errors.
 *
 * They are values, never thrown: they travel inside `Err`. Each failure reason
 * is its own type with a literal `kind` discriminant, so a `Result` consumer
 * can `switch (error.kind)` exhaustively without mixing up failures.
 *
 * This file holds the cross-cutting errors that ports return. Errors for
 * specific business rules live next to their aggregate (e.g.
 * `domain/timetracking/errors.ts`).
 */
export abstract class AppError {
	abstract readonly kind: string;
	constructor(readonly message: string) {}
}

/** An input value breaks the rules of a value object or entity. */
export class ValidationError extends AppError {
	readonly kind = 'ValidationError' as const;
	constructor(
		readonly field: string,
		message: string
	) {
		super(`${field}: ${message}`);
	}
}

/** Network failure talking to an external service (timeout, DNS, offline...). */
export class NetworkError extends AppError {
	readonly kind = 'NetworkError' as const;
}

/** GitHub API quota exhausted; `resetsAt` says when to retry. */
export class GitHubRateLimitError extends AppError {
	readonly kind = 'GitHubRateLimitError' as const;
	constructor(
		message: string,
		readonly resetsAtEpochMs: number
	) {
		super(message);
	}
}

/** The remote state changed since the last sync and the local change can't be applied. */
export class SyncConflictError extends AppError {
	readonly kind = 'SyncConflictError' as const;
	constructor(
		message: string,
		readonly aggregateId: string
	) {
		super(message);
	}
}

/** Local persistence (SQLite) failure. */
export class StorageError extends AppError {
	readonly kind = 'StorageError' as const;
}

/** Read or update of an entity that doesn't exist. */
export class NotFoundError extends AppError {
	readonly kind = 'NotFoundError' as const;
	constructor(
		readonly entity: string,
		readonly id: string
	) {
		super(`${entity} ${id} not found`);
	}
}

/** GitHub rejects the token (expired, revoked or missing scopes). */
export class GitHubAuthError extends AppError {
	readonly kind = 'GitHubAuthError' as const;
}

/** No GitHub token stored: the user hasn't connected an account yet. */
export class GitHubNotConnectedError extends AppError {
	readonly kind = 'GitHubNotConnectedError' as const;
	constructor() {
		super('GitHub is not connected');
	}
}

/** Unexpected GitHub response: GraphQL errors, HTTP status or an unknown data shape. */
export class GitHubApiError extends AppError {
	readonly kind = 'GitHubApiError' as const;
}

/** A link couldn't be opened in the system browser (or isn't a GitHub link). */
export class BrowserOpenError extends AppError {
	readonly kind = 'BrowserOpenError' as const;
}

/** The installer of a new version could not be verified or opened. */
export class UpdateInstallError extends AppError {
	readonly kind = 'UpdateInstallError' as const;
	constructor(
		message: string,
		/** `rejected`: the file isn't the one GitHub published. */
		readonly reason: 'rejected' | 'failed'
	) {
		super(message);
	}
}
