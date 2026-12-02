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

describe('Detectar que el usuario se fue y ha vuelto', () => {
	it('sin pasar del umbral no hay nada que preguntar', () => {
		expect(run([[0, 0], [5, 5], [9, 9], [10, 0]]).periods).toEqual([]);
	});

	it('al volver, el rato va desde que dejó de haber actividad hasta la última actividad', () => {
		// Sin actividad desde el minuto 2; a los 12 pasa el umbral; vuelve en el 30 (la muestra del 31 dice 1 min).
		expect(run([[0, 0], [12, 10], [20, 18], [31, 1]]).periods).toEqual([{ from: 2, to: 30 }]);
	});

	it('el inicio no se mueve mientras sigue ausente', () => {
		const { state } = run([[12, 10], [40, 38]]);
		expect(state.awaySinceEpochMs).toBe(T0 + 2 * MIN);
	});

	it('si el escritorio no dice la inactividad, no pregunta nunca', () => {
		expect(run([[0, null], [30, null]]).periods).toEqual([]);
	});

	it('dos ausencias dan dos ratos', () => {
		expect(run([[12, 10], [15, 0], [40, 11], [50, 0]]).periods).toEqual([{ from: 2, to: 15 }, { from: 29, to: 50 }]);
	});
});
