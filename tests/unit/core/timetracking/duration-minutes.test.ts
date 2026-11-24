import { describe, expect, it } from 'vitest';
import { DurationMinutes } from '#core/domain/timetracking/duration-minutes';
import { unwrap, unwrapErr } from '../../../support/fixtures';

describe('DurationMinutes: estimaciones e imputaciones', () => {
	it.each([
		['90', 90],
		['45m', 45],
		['2h', 120],
		['1.5h', 90],
		['1,5h', 90],
		['1h30', 90],
		['1h 30m', 90]
	])('parsea la entrada de teclado "%s" como %i minutos', (input, minutes) => {
		expect(unwrap(DurationMinutes.parse(input)).minutes).toBe(minutes);
	});

	it('rechaza entradas no válidas, negativas o fraccionarias', () => {
		for (const input of ['', 'h', 'abc', '1h30x']) expect(unwrapErr(DurationMinutes.parse(input)).kind).toBe('ValidationError');
		expect(unwrapErr(DurationMinutes.of(-1)).kind).toBe('ValidationError');
		expect(unwrapErr(DurationMinutes.of(1.5)).kind).toBe('ValidationError');
	});

	it('formatea y opera sin bajar de cero', () => {
		const d = unwrap(DurationMinutes.of(90));
		expect(d.format()).toBe('1h 30m');
		expect(unwrap(DurationMinutes.of(120)).format()).toBe('2h');
		expect(d.minusOrZero(unwrap(DurationMinutes.of(200))).minutes).toBe(0);
		expect(unwrap(d.plus(d)).minutes).toBe(180);
	});
});
