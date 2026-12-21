import { describe, expect, it } from 'vitest';
import { combine, combineAll, err, ok, type Result } from '#core/shared/result';
import { ValidationError } from '#core/shared/errors';

const parsePositive = (n: number): Result<number, ValidationError> =>
	n > 0 ? ok(n) : err(new ValidationError('n', 'must be positive'));

describe('Railway: chaining steps that can fail', () => {
	it('carries the value through map/andThen while everything is Ok', () => {
		// parse → double → validate again → final match
		const result = parsePositive(2)
			.map((n) => n * 2)
			.andThen(parsePositive)
			.match({ ok: (n) => `ok:${n}`, err: (e) => `err:${e.kind}` });
		expect(result).toBe('ok:4');
	});

	it('stops the chain at the first Err and does not run the following steps', () => {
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

	it('mapErr transforms only the error and unwrapOr gives a default value', () => {
		expect(err<string>('boom').mapErr((e) => e.length).match({ ok: () => 0, err: (n) => n })).toBe(4);
		expect(parsePositive(-1).unwrapOr(0)).toBe(0);
		expect(parsePositive(3).unwrapOr(0)).toBe(3);
	});
});

describe('combine: validating several values at once', () => {
	it('returns the tuple of values if all are Ok', () => {
		const result = combine([ok(1), ok('a'), ok(true)]);
		expect(result.isOk() && result.value).toEqual([1, 'a', true]);
	});

	it('returns the first Err', () => {
		const result = combineAll([parsePositive(1), parsePositive(-2), parsePositive(-3)]);
		expect(result.isErr() && result.error.message).toBe('n: must be positive');
	});
});
