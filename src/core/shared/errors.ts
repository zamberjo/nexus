/**
 * Errores tipados del sistema.
 *
 * Son valores (no se lanzan): viajan dentro de `Err`. Cada motivo de fallo es un
 * tipo distinto con un discriminante `kind` literal, para que quien consuma un
 * `Result` pueda hacer `switch (error.kind)` exhaustivo sin confundir un fallo
 * con otro.
 *
 * Aquí viven los errores transversales que aparecen en los puertos. Los
 * errores de reglas de negocio concretas viven junto a su agregado
 * (p. ej. `domain/timetracking/errors.ts`).
 */
export abstract class AppError {
	abstract readonly kind: string;
	constructor(readonly message: string) {}
}

/** Un dato de entrada no cumple las reglas de un Value Object o entidad. */
export class ValidationError extends AppError {
	readonly kind = 'ValidationError' as const;
	constructor(
		readonly field: string,
		message: string
	) {
		super(`${field}: ${message}`);
	}
}

/** Fallo de red al hablar con un servicio externo (timeout, DNS, offline...). */
export class NetworkError extends AppError {
	readonly kind = 'NetworkError' as const;
}

/** GitHub ha agotado la cuota de la API; `resetsAt` indica cuándo reintentar. */
export class GitHubRateLimitError extends AppError {
	readonly kind = 'GitHubRateLimitError' as const;
	constructor(
		message: string,
		readonly resetsAtEpochMs: number
	) {
		super(message);
	}
}

/** El estado remoto cambió desde la última sincronización y no se puede aplicar el cambio local. */
export class SyncConflictError extends AppError {
	readonly kind = 'SyncConflictError' as const;
	constructor(
		message: string,
		readonly aggregateId: string
	) {
		super(message);
	}
}

/** Fallo de la persistencia local (SQLite). */
export class StorageError extends AppError {
	readonly kind = 'StorageError' as const;
}

/** Se pidió actualizar/leer una entidad que no existe. */
export class NotFoundError extends AppError {
	readonly kind = 'NotFoundError' as const;
	constructor(
		readonly entity: string,
		readonly id: string
	) {
		super(`${entity} ${id} not found`);
	}
}

/** GitHub rechaza el token (caducado, revocado o sin permisos suficientes). */
export class GitHubAuthError extends AppError {
	readonly kind = 'GitHubAuthError' as const;
}

/** No hay token de GitHub guardado: el usuario aún no ha conectado su cuenta. */
export class GitHubNotConnectedError extends AppError {
	readonly kind = 'GitHubNotConnectedError' as const;
	constructor() {
		super('GitHub is not connected');
	}
}

/** GitHub respondió algo inesperado: errores GraphQL, estado HTTP o forma de datos desconocidos. */
export class GitHubApiError extends AppError {
	readonly kind = 'GitHubApiError' as const;
}

/** No se pudo abrir un enlace en el navegador del sistema (o no es de GitHub). */
export class BrowserOpenError extends AppError {
	readonly kind = 'BrowserOpenError' as const;
}
