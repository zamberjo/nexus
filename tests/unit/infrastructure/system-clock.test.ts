import { describe, expect, it } from 'vitest';
import { SystemClock } from '#infrastructure/system/system-clock';
import { day } from '../../support/fixtures';

describe('System clock', () => {
	it('a civil day runs from local midnight to the next local midnight', () => {
		const { start, end } = new SystemClock().dayBounds(day('2026-11-26'));
		const from = new Date(start.epochMs);
		expect([from.getFullYear(), from.getMonth(), from.getDate(), from.getHours(), from.getMinutes()]).toEqual([2026, 10, 26, 0, 0]);
		const to = new Date(end.epochMs);
		expect([to.getDate(), to.getHours()]).toEqual([27, 0]);
	});

	it('today contains the current instant', () => {
		const clock = new SystemClock();
		const { start, end } = clock.dayBounds(clock.today());
		expect(clock.now().epochMs).toBeGreaterThanOrEqual(start.epochMs);
		expect(clock.now().epochMs).toBeLessThan(end.epochMs);
	});
});
