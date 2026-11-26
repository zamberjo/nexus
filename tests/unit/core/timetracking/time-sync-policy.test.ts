import { describe, expect, it } from 'vitest';
import { TimeEntry } from '#core/domain/timetracking/time-entry';
import { TimeEntryId } from '#core/domain/timetracking/time-entry-id';
import { TimeRange } from '#core/domain/timetracking/time-range';
import { TimeSyncPolicy, type TimeSyncPolicyConfig } from '#core/domain/timetracking/time-sync-policy';
import { at, taskId, unwrap, unwrapErr } from '../../../support/fixtures';

const NOW = at('2026-11-23T18:00:00Z');
let seq = 0;

/** Entrada cerrada de `minutes` minutos (los segundos sueltos permiten probar la acumulación). */
function closed(minutes: number, extraSeconds = 0): TimeEntry {
	seq += 1;
	const start = at('2026-11-23T08:00:00Z');
	const end = start.plusMinutes(minutes + extraSeconds / 60);
	return unwrap(
		TimeEntry.logManual({
			id: unwrap(TimeEntryId.of(`e${seq}`)),
			taskId: taskId('t'),
			range: unwrap(TimeRange.between(start, end)),
			note: null,
			at: NOW
		})
	);
}

const policy = (overrides: Partial<TimeSyncPolicyConfig> = {}) =>
	unwrap(TimeSyncPolicy.create({ ...TimeSyncPolicy.DEFAULT_CONFIG, ...overrides }));

describe('TimeSyncPolicy: acumulación y redondeo', () => {
	it('suma en ms antes de redondear, para no perder tiempo en sesiones cortas', () => {
		// 4 sesiones de 1m30s = 6 min; redondeando por sesión saldrían 4 u 8.
		const entries = [closed(1, 30), closed(1, 30), closed(1, 30), closed(1, 30)];
		expect(policy().trackedMinutes(entries, NOW)).toBe(6);
	});

	it.each([
		['up', 61, 75],
		['nearest', 67, 60],
		['nearest', 68, 75],
		['down', 74, 60]
	] as const)('modo %s con incremento de 15: %i min → %i min', (roundingMode, minutes, expected) => {
		expect(policy({ roundingMode }).round(minutes)).toBe(expected);
	});

	it('convierte al formato del Custom Field (horas con 2 decimales o minutos)', () => {
		expect(policy().toFieldValue(100)).toBe(1.67);
		expect(policy({ fieldUnit: 'minutes' }).toFieldValue(100)).toBe(100);
	});

	it('valida la configuración', () => {
		expect(unwrapErr(TimeSyncPolicy.create({ ...TimeSyncPolicy.DEFAULT_CONFIG, roundingIncrementMinutes: 0 })).kind).toBe(
			'ValidationError'
		);
	});
});

describe('TimeSyncPolicy: cuándo subir a GitHub', () => {
	it('sube el TOTAL redondeado la primera vez que hay tiempo', () => {
		expect(policy().decide({ entries: [closed(100)], now: NOW, baselineMinutes: 0, lastSyncedFieldValue: null })).toEqual({
			kind: 'push',
			roundedMinutes: 105,
			fieldValue: 1.75
		});
	});

	it('no sube mientras el cronómetro corre, salvo pushWhileRunning', () => {
		const runningEntry = TimeEntry.start({ id: unwrap(TimeEntryId.of('run')), taskId: taskId('t'), at: at('2026-11-23T17:00:00Z'), note: null });
		const input = { entries: [closed(30), runningEntry], now: NOW, baselineMinutes: 0, lastSyncedFieldValue: null };
		expect(policy().decide(input)).toMatchObject({ kind: 'skip', reason: 'timer_running' });
		expect(policy({ pushWhileRunning: true }).decide(input)).toMatchObject({ kind: 'push', roundedMinutes: 90 });
	});

	it('omite cambios nulos o menores que el delta mínimo', () => {
		expect(policy().decide({ entries: [], now: NOW, baselineMinutes: 0, lastSyncedFieldValue: null })).toMatchObject({ reason: 'nothing_tracked' });
		expect(policy().decide({ entries: [closed(60)], now: NOW, baselineMinutes: 0, lastSyncedFieldValue: 1 })).toMatchObject({ reason: 'unchanged' });
		expect(
			policy({ roundingIncrementMinutes: 1, minimumDeltaMinutes: 10 }).decide({ entries: [closed(65)], now: NOW, baselineMinutes: 0, lastSyncedFieldValue: 1 })
		).toMatchObject({ reason: 'below_minimum_delta' });
	});

	it('suma la base que ya tenía GitHub y no sube si Nexus no ha añadido nada', () => {
		expect(policy().decide({ entries: [closed(30)], now: NOW, baselineMinutes: 120, lastSyncedFieldValue: null })).toEqual({
			kind: 'push',
			roundedMinutes: 150,
			fieldValue: 2.5
		});
		expect(policy().decide({ entries: [], now: NOW, baselineMinutes: 120, lastSyncedFieldValue: null })).toMatchObject({
			kind: 'skip',
			reason: 'nothing_tracked'
		});
		expect(policy().decide({ entries: [closed(30)], now: NOW, baselineMinutes: 120, lastSyncedFieldValue: 2.5 })).toMatchObject({
			reason: 'unchanged'
		});
	});

	it('también sube correcciones a la baja (se borró una entrada)', () => {
		expect(policy().decide({ entries: [closed(30)], now: NOW, baselineMinutes: 0, lastSyncedFieldValue: 2 })).toEqual({
			kind: 'push',
			roundedMinutes: 30,
			fieldValue: 0.5
		});
	});
});
