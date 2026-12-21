import { describe, expect, it } from 'vitest';
import { DurationMinutes } from '#core/domain/timetracking/duration-minutes';
import { unwrap, unwrapErr } from '../../../support/fixtures';

describe('DurationMinutes: estimates and logged time', () => {
	it.each([
		['90', 90],
		['45m', 45],
		['2h', 120],
		['1.5h', 90],
		['1,5h', 90],
		['1h30', 90],
		['1h 30m', 90]
	])('parses the keyboard input "%s" as %i minutes', (input, minutes) => {
		expect(unwrap(DurationMinutes.parse(input)).minutes).toBe(minutes);
	});

	it('rejects invalid, negative or fractional input', () => {
		for (const input of ['', 'h', 'abc', '1h30x']) expect(unwrapErr(DurationMinutes.parse(input)).kind).toBe('ValidationError');
		expect(unwrapErr(DurationMinutes.of(-1)).kind).toBe('ValidationError');
		expect(unwrapErr(DurationMinutes.of(1.5)).kind).toBe('ValidationError');
	});

	it('formats and does arithmetic without going below zero', () => {
		const d = unwrap(DurationMinutes.of(90));
		expect(d.format()).toBe('1h 30m');
		expect(unwrap(DurationMinutes.of(120)).format()).toBe('2h');
		expect(d.minusOrZero(unwrap(DurationMinutes.of(200))).minutes).toBe(0);
		expect(unwrap(d.plus(d)).minutes).toBe(180);
	});
});
