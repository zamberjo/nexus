/**
 * Railway Oriented Programming.
 *
 * `Result<T, E>` es una unión discriminada `Ok<T> | Err<E>` con métodos para
 * encadenar pasos (`map`, `andThen`, `mapErr`) y un único `match` al final.
 * Ningún puerto, caso de uso ni adaptador del core lanza excepciones para
 * fallos esperados: los devuelve como `Err` tipado.
 */
export type Result<T, E> = Ok<T, E> | Err<T, E>;
export type AsyncResult<T, E> = Promise<Result<T, E>>;

interface ResultMethods<T, E> {
	isOk(): this is Ok<T, E>;
	isErr(): this is Err<T, E>;
	map<U>(fn: (value: T) => U): Result<U, E>;
	mapErr<F>(fn: (error: E) => F): Result<T, F>;
	andThen<U, F>(fn: (value: T) => Result<U, F>): Result<U, E | F>;
	/** Ejecuta un efecto con el valor sin alterar el resultado. */
	tap(fn: (value: T) => void): Result<T, E>;
	match<R>(handlers: { ok: (value: T) => R; err: (error: E) => R }): R;
	unwrapOr<U>(fallback: U): T | U;
}

export class Ok<T, E = never> implements ResultMethods<T, E> {
	readonly ok = true as const;
	constructor(readonly value: T) {}

	isOk(): this is Ok<T, E> {
		return true;
	}
	isErr(): this is Err<T, E> {
		return false;
	}
	map<U>(fn: (value: T) => U): Result<U, E> {
		return new Ok(fn(this.value));
	}
	mapErr<F>(): Result<T, F> {
		return new Ok(this.value);
	}
	andThen<U, F>(fn: (value: T) => Result<U, F>): Result<U, E | F> {
		return fn(this.value);
	}
	tap(fn: (value: T) => void): Result<T, E> {
		fn(this.value);
		return this;
	}
	match<R>(handlers: { ok: (value: T) => R; err: (error: E) => R }): R {
		return handlers.ok(this.value);
	}
	unwrapOr(): T {
		return this.value;
	}
}

export class Err<T, E> implements ResultMethods<T, E> {
	readonly ok = false as const;
	constructor(readonly error: E) {}

	isOk(): this is Ok<T, E> {
		return false;
	}
	isErr(): this is Err<T, E> {
		return true;
	}
	map<U>(): Result<U, E> {
		return new Err(this.error);
	}
	mapErr<F>(fn: (error: E) => F): Result<T, F> {
		return new Err(fn(this.error));
	}
	andThen<U, F>(): Result<U, E | F> {
		return new Err(this.error);
	}
	tap(): Result<T, E> {
		return this;
	}
	match<R>(handlers: { ok: (value: T) => R; err: (error: E) => R }): R {
		return handlers.err(this.error);
	}
	unwrapOr<U>(fallback: U): U {
		return fallback;
	}
}

export const ok = <T, E = never>(value: T): Result<T, E> => new Ok<T, E>(value);
export const err = <E, T = never>(error: E): Result<T, E> => new Err<T, E>(error);

type OkValues<R extends readonly Result<unknown, unknown>[]> = {
	[K in keyof R]: R[K] extends Result<infer T, unknown> ? T : never;
};
type ErrUnion<R extends readonly Result<unknown, unknown>[]> =
	R[number] extends Result<unknown, infer E> ? E : never;

/**
 * Combina una tupla de resultados: `Ok` con todos los valores, o el primer `Err`.
 * Útil para validar varios Value Objects a la vez en una factoría.
 */
export function combine<const R extends readonly Result<unknown, unknown>[]>(
	results: R
): Result<OkValues<R>, ErrUnion<R>> {
	const values: unknown[] = [];
	for (const result of results) {
		if (result.isErr()) return err(result.error as ErrUnion<R>);
		values.push(result.value);
	}
	return ok(values as OkValues<R>);
}

/** Variante para colecciones homogéneas de longitud variable. */
export function combineAll<T, E>(results: readonly Result<T, E>[]): Result<readonly T[], E> {
	const values: T[] = [];
	for (const result of results) {
		if (result.isErr()) return err(result.error);
		values.push(result.value);
	}
	return ok(values);
}
