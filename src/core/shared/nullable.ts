import { ok, type Result } from './result';

/**
 * Applies a parser only when the value is present. `null` stays an explicit
 * absence: `parseNullable(null, f)` is `Ok(null)`.
 */
export function parseNullable<In, Out, E>(
	value: In | null,
	parse: (value: In) => Result<Out, E>
): Result<Out | null, E> {
	return value === null ? ok(null) : parse(value);
}
