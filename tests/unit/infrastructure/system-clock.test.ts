import { describe, expect, it } from 'vitest';
import { SystemClock } from '#infrastructure/system/system-clock';
import { day } from '../../support/fixtures';

describe('Reloj del sistema', () => {
	it('un día civil va de medianoche local a la medianoche local siguiente', () => {
		const { start, end } = new SystemClock().dayBounds(day('2026-11-26'));
		const from = new Date(start.epochMs);
		expect([from.getFullYear(), from.getMonth(), from.getDate(), from.getHours(), from.getMinutes()]).toEqual([2026, 10, 26, 0, 0]);
		const to = new Date(end.epochMs);
		expect([to.getDate(), to.getHours()]).toEqual([27, 0]);
	});

	it('el día de hoy contiene el instante actual', () => {
		const clock = new SystemClock();
		const { start, end } = clock.dayBounds(clock.today());
		expect(clock.now().epochMs).toBeGreaterThanOrEqual(start.epochMs);
		expect(clock.now().epochMs).toBeLessThan(end.epochMs);
	});
});
