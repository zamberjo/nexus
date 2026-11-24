import { describe, expect, it } from 'vitest';
import { Instant, LocalDate } from '#core/shared/time';
import { at, day, unwrapErr } from '../../../support/fixtures';

describe('LocalDate: el "día" del usuario', () => {
	it('rechaza formatos y fechas de calendario imposibles', () => {
		expect(unwrapErr(LocalDate.parse('2026-2-1')).kind).toBe('ValidationError');
		expect(unwrapErr(LocalDate.parse('2026-02-30')).kind).toBe('ValidationError');
	});

	it('suma días cruzando meses y años, y calcula distancias', () => {
		expect(day('2026-12-31').plusDays(1).iso).toBe('2027-01-01');
		expect(day('2026-03-01').plusDays(-1).iso).toBe('2026-02-28');
		expect(day('2026-11-20').daysUntil(day('2026-11-23'))).toBe(3);
		expect(day('2026-11-20').isBefore(day('2026-11-23'))).toBe(true);
	});
});

describe('Instant', () => {
	it('se construye desde ISO, compara y tiene igualdad estructural', () => {
		const a = at('2026-11-23T10:00:00Z');
		expect(a.plusMinutes(30).toIso()).toBe('2026-11-23T10:30:00.000Z');
		expect(a.isBefore(a.plusMinutes(1))).toBe(true);
		expect(a.equals(at('2026-11-23T10:00:00.000Z'))).toBe(true);
		expect(unwrapErr(Instant.fromIso('yesterday')).kind).toBe('ValidationError');
	});
});
