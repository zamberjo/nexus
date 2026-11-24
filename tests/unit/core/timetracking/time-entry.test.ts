import { describe, expect, it } from 'vitest';
import { TimeEntry } from '#core/domain/timetracking/time-entry';
import { TimeEntryId } from '#core/domain/timetracking/time-entry-id';
import { TimeRange } from '#core/domain/timetracking/time-range';
import { at, taskId, unwrap, unwrapErr } from '../../../support/fixtures';

const id = unwrap(TimeEntryId.of('entry-1'));
const START = at('2026-11-23T09:00:00Z');

const running = () => TimeEntry.start({ id, taskId: taskId('task-1'), at: START, note: '  ' });
const range = (from: string, to: string) => unwrap(TimeRange.between(at(from), at(to)));

describe('Cronómetro: start / stop', () => {
	it('una entrada arrancada corre hasta que se detiene', () => {
		const entry = running();
		expect(entry.isRunning).toBe(true);
		expect(entry.range).toBeNull();
		expect(entry.note).toBeNull(); // nota en blanco = sin nota
		expect(entry.elapsedMs(at('2026-11-23T09:25:00Z'))).toBe(25 * 60_000);

		const stopped = unwrap(entry.stop(at('2026-11-23T10:00:00Z')));
		expect(stopped.isRunning).toBe(false);
		expect(stopped.elapsedMs(at('2026-11-23T23:00:00Z'))).toBe(60 * 60_000); // ya no depende de "now"
		expect(stopped.domainEvents.map((e) => e.type)).toEqual(['TimeEntryStarted', 'TimeEntryStopped']);
	});

	it('no se puede detener dos veces ni antes de haber empezado', () => {
		const stopped = unwrap(running().stop(at('2026-11-23T10:00:00Z')));
		expect(unwrapErr(stopped.stop(at('2026-11-23T11:00:00Z'))).kind).toBe('TimeEntryAlreadyStoppedError');
		expect(unwrapErr(running().stop(at('2026-11-23T08:00:00Z'))).kind).toBe('ValidationError');
	});
});

describe('Imputación y edición manual de bloques', () => {
	it('logManual crea una entrada cerrada; debe durar al menos un minuto', () => {
		const entry = unwrap(
			TimeEntry.logManual({ id, taskId: taskId('t'), range: range('2026-11-22T15:00:00Z', '2026-11-22T17:00:00Z'), note: 'review', at: START })
		);
		expect(entry.source).toBe('manual');
		expect(entry.range?.durationMs).toBe(2 * 3_600_000);

		const tooShort = range('2026-11-22T15:00:00Z', '2026-11-22T15:00:30Z');
		expect(unwrapErr(TimeEntry.logManual({ id, taskId: taskId('t'), range: tooShort, note: null, at: START })).kind).toBe(
			'EmptyTimeEntryError'
		);
	});

	it('adjust corrige un bloque cerrado, pero no uno que sigue corriendo', () => {
		expect(unwrapErr(running().adjust(range('2026-11-23T09:00:00Z', '2026-11-23T09:30:00Z'), START)).kind).toBe(
			'TimeEntryStillRunningError'
		);
		const stopped = unwrap(running().stop(at('2026-11-23T18:00:00Z'))); // se olvidó pararlo
		const fixed = unwrap(stopped.adjust(range('2026-11-23T09:00:00Z', '2026-11-23T10:15:00Z'), at('2026-11-23T18:01:00Z')));
		expect(fixed.range?.durationMs).toBe(75 * 60_000);
		expect(fixed.domainEvents.at(-1)?.type).toBe('TimeEntryAdjusted');
	});
});

describe('TimeRange', () => {
	it('exige end >= start y detecta solapes estrictos', () => {
		expect(unwrapErr(TimeRange.between(at('2026-11-23T10:00:00Z'), START)).kind).toBe('ValidationError');
		const morning = range('2026-11-23T09:00:00Z', '2026-11-23T10:00:00Z');
		expect(morning.overlaps(range('2026-11-23T09:30:00Z', '2026-11-23T11:00:00Z'))).toBe(true);
		expect(morning.overlaps(range('2026-11-23T10:00:00Z', '2026-11-23T11:00:00Z'))).toBe(false);
	});
});
