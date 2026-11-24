import { ok, type Result } from './result';

/**
 * Aplica un parser solo si el valor está presente. Conserva `null` como
 * ausencia explícita: `parseNullable(null, f)` es `Ok(null)`.
 */
export function parseNullable<In, Out, E>(
	value: In | null,
	parse: (value: In) => Result<Out, E>
): Result<Out | null, E> {
	return value === null ? ok(null) : parse(value);
}
