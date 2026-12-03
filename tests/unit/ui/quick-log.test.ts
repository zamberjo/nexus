import { describe, expect, it } from 'vitest';
import { quickBlock } from '../../../src/ui/quick-log';

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const NOW = at(2026, 12, 3, 17, 30);

describe('Imputar solo con la duración', () => {
	it('hoy, el bloque termina ahora', () => {
		expect(quickBlock({ date: '2026-12-03', minutes: 90, nowEpochMs: NOW, entries: [] })).toEqual({ start: at(2026, 12, 3, 16, 0), end: NOW });
	});

	it('otro día sin nada imputado, empieza a las 09:00', () => {
		expect(quickBlock({ date: '2026-12-01', minutes: 45, nowEpochMs: NOW, entries: [] })).toEqual({ start: at(2026, 12, 1, 9, 0), end: at(2026, 12, 1, 9, 45) });
	});

	it('otro día con bloques, empieza donde acaba el último de ese día', () => {
		const entries = [
			{ start: at(2026, 12, 1, 9, 0), end: at(2026, 12, 1, 11, 0) },
			{ start: at(2026, 12, 1, 15, 0), end: at(2026, 12, 1, 16, 30) },
			{ start: at(2026, 12, 2, 9, 0), end: at(2026, 12, 2, 18, 0) }
		];
		expect(quickBlock({ date: '2026-12-01', minutes: 60, nowEpochMs: NOW, entries })).toEqual({ start: at(2026, 12, 1, 16, 30), end: at(2026, 12, 1, 17, 30) });
	});

	it('sin una duración positiva no hay bloque', () => {
		expect(quickBlock({ date: '2026-12-01', minutes: 0, nowEpochMs: NOW, entries: [] })).toBeNull();
	});
});
