import { beforeEach, describe, expect, it } from 'vitest';
import { TimeEntry } from '#core/domain/timetracking/time-entry';
import { TimeEntryId } from '#core/domain/timetracking/time-entry-id';
import { TimeRange } from '#core/domain/timetracking/time-range';
import { DomainEventLog } from '#infrastructure/persistence/sqlite/domain-event-log';
import { SqliteTimeEntryRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-time-entry-repository';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { at, SequentialIds, taskId, unwrap, unwrapErr } from '../../support/fixtures';

let db: NodeSqliteDatabase;
let repo: SqliteTimeEntryRepository;

const entryId = (value: string) => unwrap(TimeEntryId.of(value));
const start = (id: string, iso: string, task = 't1') =>
	TimeEntry.start({ id: entryId(id), taskId: taskId(task), at: at(iso), note: null });

beforeEach(() => {
	db = NodeSqliteDatabase.inMemory();
	db.raw.exec(`INSERT INTO tasks (id, title, created_at, updated_at) VALUES ('t1', 'A', 0, 0), ('t2', 'B', 0, 0)`);
	repo = new SqliteTimeEntryRepository(db, new DomainEventLog(new SequentialIds('evt'), 'device-1'));
});

describe('Repositorio de entradas de tiempo', () => {
	it('un cronómetro arrancado se encuentra como el que está en marcha', async () => {
		unwrap(await repo.create(start('e1', '2026-11-03T09:00:00Z')));

		const running = unwrap(await repo.findRunning());
		expect(running?.id.value).toBe('e1');
		expect(running?.isRunning).toBe(true);
		expect(running?.source).toBe('timer');
	});

	it('parar el cronómetro guarda el fin y deja de haber uno en marcha', async () => {
		const entry = start('e1', '2026-11-03T09:00:00Z');
		unwrap(await repo.create(entry));
		unwrap(await repo.update(unwrap(entry.stop(at('2026-11-03T10:30:00Z'))).clearEvents()));

		expect(unwrap(await repo.findRunning())).toBeNull();
		const stored = unwrap(await repo.findById(entryId('e1')));
		expect(stored?.elapsedMs(at('2030-01-01T00:00:00Z'))).toBe(90 * 60_000);
	});

	it('una entrada manual conserva rango y nota, y las de una tarea salen en orden cronológico', async () => {
		const range = unwrap(TimeRange.between(at('2026-11-02T15:00:00Z'), at('2026-11-02T17:00:00Z')));
		unwrap(await repo.create(start('late', '2026-11-03T09:00:00Z')));
		unwrap(await repo.create(unwrap(TimeEntry.logManual({ id: entryId('early'), taskId: taskId('t1'), range, note: ' revisión ', at: at('2026-11-03T08:00:00Z') }))));
		unwrap(await repo.create(unwrap(start('other', '2026-11-01T09:00:00Z', 't2').stop(at('2026-11-01T10:00:00Z')))));

		const entries = unwrap(await repo.findByTask(taskId('t1')));
		expect(entries.map((e) => e.id.value)).toEqual(['early', 'late']);
		expect(entries[0]!.note).toBe('revisión');
		expect(entries[0]!.source).toBe('manual');
	});

	it('el esquema impide un segundo cronómetro aunque se salte el caso de uso', async () => {
		unwrap(await repo.create(start('e1', '2026-11-03T09:00:00Z')));
		expect(unwrapErr(await repo.create(start('e2', '2026-11-03T09:05:00Z', 't2'))).kind).toBe('StorageError');
	});

	it('actualizar una entrada inexistente es NotFoundError', async () => {
		const ghost = unwrap(start('ghost', '2026-11-03T09:00:00Z').stop(at('2026-11-03T10:00:00Z')));
		expect(unwrapErr(await repo.update(ghost)).kind).toBe('NotFoundError');
	});

	it('guarda los eventos de cada transición en el log', async () => {
		const entry = start('e1', '2026-11-03T09:00:00Z');
		unwrap(await repo.create(entry));
		unwrap(await repo.update(unwrap(entry.clearEvents().stop(at('2026-11-03T10:00:00Z')))));
		expect(db.raw.prepare('SELECT event_type FROM domain_events ORDER BY seq').all().map((r) => r.event_type)).toEqual([
			'TimeEntryStarted',
			'TimeEntryStopped'
		]);
	});
});
