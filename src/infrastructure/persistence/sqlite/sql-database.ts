import type { AsyncResult } from '#core/shared/result';
import { AppError, type StorageError } from '#core/shared/errors';

/** Valores que cruzan la frontera con SQLite: los mismos que admite el esquema. */
export type SqlValue = string | number | null;
export type SqlRow = Readonly<Record<string, SqlValue>>;

export interface SqlStatement {
	readonly sql: string;
	readonly params: readonly SqlValue[];
	/**
	 * Filas que debe afectar la sentencia. Si no coincide, la transacción entera
	 * se deshace y se devuelve `UnmetExpectationError` con el índice de la
	 * sentencia. Los repositorios lo usan para detectar un `update` sobre una
	 * fila inexistente sin una lectura previa.
	 */
	readonly expectChanges?: number;
}

/** Una sentencia con `expectChanges` afectó a un número distinto de filas. */
export class UnmetExpectationError extends AppError {
	readonly kind = 'UnmetExpectationError' as const;
	constructor(
		readonly statementIndex: number,
		readonly expected: number,
		readonly actual: number
	) {
		super(`statement ${statementIndex} changed ${actual} rows, expected ${expected}`);
	}
}

/**
 * Puerto mínimo sobre SQLite que comparten los repositorios.
 *
 * Las escrituras van siempre en lote (`transaction`) porque el driver real
 * vive al otro lado del IPC de Tauri: el lote entero se ejecuta en Rust en una
 * sola transacción, sin idas y vueltas que dejen la base a medio escribir.
 * Los adaptadores traducen cualquier excepción del driver a `StorageError`.
 */
export interface SqlDatabase {
	select(sql: string, params?: readonly SqlValue[]): AsyncResult<readonly SqlRow[], StorageError>;
	transaction(statements: readonly SqlStatement[]): AsyncResult<void, StorageError | UnmetExpectationError>;
}
