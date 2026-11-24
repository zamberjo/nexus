import { describe, expect, it } from 'vitest';
import { combine, combineAll, err, ok, type Result } from '#core/shared/result';
import { ValidationError } from '#core/shared/errors';

const parsePositive = (n: number): Result<number, ValidationError> =>
	n > 0 ? ok(n) : err(new ValidationError('n', 'must be positive'));

describe('Railway: encadenar pasos que pueden fallar', () => {
	it('propaga el valor por map/andThen mientras todo es Ok', () => {
		// parsea → duplica → vuelve a validar → match final
		const result = parsePositive(2)
			.map((n) => n * 2)
			.andThen(parsePositive)
			.match({ ok: (n) => `ok:${n}`, err: (e) => `err:${e.kind}` });
		expect(result).toBe('ok:4');
	});

	it('corta la cadena en el primer Err y no ejecuta los pasos siguientes', () => {
		let executed = false;
		const result = parsePositive(-1)
			.map((n) => {
				executed = true;
				return n;
			})
			.andThen(parsePositive);
		expect(executed).toBe(false);
		expect(result.isErr() && result.error.field).toBe('n');
	});

	it('mapErr transforma solo el error y unwrapOr da un valor por defecto', () => {
		expect(err<string>('boom').mapErr((e) => e.length).match({ ok: () => 0, err: (n) => n })).toBe(4);
		expect(parsePositive(-1).unwrapOr(0)).toBe(0);
		expect(parsePositive(3).unwrapOr(0)).toBe(3);
	});
});

describe('combine: validar varios valores a la vez', () => {
	it('devuelve la tupla de valores si todos son Ok', () => {
		const result = combine([ok(1), ok('a'), ok(true)]);
		expect(result.isOk() && result.value).toEqual([1, 'a', true]);
	});

	it('devuelve el primer Err', () => {
		const result = combineAll([parsePositive(1), parsePositive(-2), parsePositive(-3)]);
		expect(result.isErr() && result.error.message).toBe('n: must be positive');
	});
});
