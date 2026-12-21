import { describe, expect, it } from 'vitest';
import { ACTIVE, observeIdle, type IdleWatchState } from '../../../src/ui/idle-watch';

const MIN = 60_000;
const T0 = Date.parse('2026-11-03T10:00:00Z');
const TEN = 10 * MIN;

function run(samples: [number, number | null][]) {
	let state: IdleWatchState = ACTIVE;
	const periods: { from: number; to: number }[] = [];
	for (const [atMin, idleMin] of samples) {
		const r = observeIdle(state, { nowEpochMs: T0 + atMin * MIN, idleMs: idleMin === null ? null : idleMin * MIN }, TEN);
		state = r.state;
		if (r.returned !== null) periods.push({ from: (r.returned.fromEpochMs - T0) / MIN, to: (r.returned.toEpochMs - T0) / MIN });
	}
	return { state, periods };
}

describe('Detecting that the user left and came back', () => {
	it('below the threshold there is nothing to ask', () => {
		expect(run([[0, 0], [5, 5], [9, 9], [10, 0]]).periods).toEqual([]);
	});

	it('on return, the period runs from when activity stopped until the last activity', () => {
		// No activity since minute 2; the threshold passes at 12; back at 30 (the sample at 31 says 1 min).
		expect(run([[0, 0], [12, 10], [20, 18], [31, 1]]).periods).toEqual([{ from: 2, to: 30 }]);
	});

	it('the start does not move while still away', () => {
		const { state } = run([[12, 10], [40, 38]]);
		expect(state.awaySinceEpochMs).toBe(T0 + 2 * MIN);
	});

	it('if the desktop does not report idle time, it never asks', () => {
		expect(run([[0, null], [30, null]]).periods).toEqual([]);
	});

	it('two absences give two periods', () => {
		expect(run([[12, 10], [15, 0], [40, 11], [50, 0]]).periods).toEqual([{ from: 2, to: 15 }, { from: 29, to: 50 }]);
	});
});
