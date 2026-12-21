import { combine, combineAll, err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { NotFoundError, StorageError } from '#core/shared/errors';
import { Instant } from '#core/shared/time';
import { parseNullable } from '#core/shared/nullable';
import { TaskId } from '#core/domain/task/task-id';
import { TIME_ENTRY_SOURCES, TimeEntry, type TimeEntrySource } from '#core/domain/timetracking/time-entry';
import { TimeEntryId } from '#core/domain/timetracking/time-entry-id';
import type { TimeEntryRepository } from '#core/domain/timetracking/time-entry-repository';
import type { DomainEventLog } from '../domain-event-log';
import { readRow } from '../row-reader';
import type { SqlDatabase, SqlRow, SqlValue } from '../sql-database';

const COLUMNS = 'id, task_id, started_at, ended_at, source, note, updated_at';

/**
 * `TimeEntryRepository` over `time_entries`. The "only one running timer" rule
 * is enforced by the `StartTimer` use case; the schema's partial unique index
 * is the second line of defence and surfaces here as `StorageError`.
 */
export class SqliteTimeEntryRepository implements TimeEntryRepository {
	constructor(
		private readonly db: SqlDatabase,
		private readonly events: DomainEventLog
	) {}

	async create(entry: TimeEntry): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO time_entries (id, task_id, started_at, ended_at, source, note, created_at, updated_at)
				      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				params: [
					entry.id.value,
					entry.taskId.value,
					entry.startedAt.epochMs,
					entry.endedAt?.epochMs ?? null,
					entry.source,
					entry.note,
					entry.updatedAt.epochMs,
					entry.updatedAt.epochMs
				]
			},
			...this.events.statements(entry.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}

	async update(entry: TimeEntry): AsyncResult<void, StorageError | NotFoundError> {
		const result = await this.db.transaction([
			{
				sql: `UPDATE time_entries SET started_at = ?, ended_at = ?, note = ?, updated_at = ?, version = version + 1
				      WHERE id = ? AND deleted_at IS NULL`,
				params: [entry.startedAt.epochMs, entry.endedAt?.epochMs ?? null, entry.note, entry.updatedAt.epochMs, entry.id.value],
				expectChanges: 1
			},
			...this.events.statements(entry.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('TimeEntry', entry.id.value)));
	}

	async findById(id: TimeEntryId): AsyncResult<TimeEntry | null, StorageError> {
		return (await this.query('id = ?', [id.value])).map((found) => found[0] ?? null);
	}

	async findRunning(): AsyncResult<TimeEntry | null, StorageError> {
		return (await this.query('ended_at IS NULL', [])).map((found) => found[0] ?? null);
	}

	async findByTask(taskId: TaskId): AsyncResult<readonly TimeEntry[], StorageError> {
		return this.query('task_id = ?', [taskId.value]);
	}

	async findByTasks(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, readonly TimeEntry[]>, StorageError> {
		if (taskIds.length === 0) return ok(new Map());
		const entries = await this.query('task_id IN (SELECT value FROM json_each(?))', [JSON.stringify(taskIds.map((id) => id.value))]);
		return entries.map((list) => {
			const byTask = new Map<string, TimeEntry[]>();
			for (const entry of list) byTask.set(entry.taskId.value, [...(byTask.get(entry.taskId.value) ?? []), entry]);
			return byTask;
		});
	}

	async sumByTask(now: Instant): AsyncResult<ReadonlyMap<string, number>, StorageError> {
		const rows = await this.db.select(
			`SELECT task_id, SUM(COALESCE(ended_at, ?) - started_at) AS ms
			 FROM time_entries WHERE deleted_at IS NULL GROUP BY task_id`,
			[now.epochMs]
		);
		if (rows.isErr()) return err(rows.error);
		return combineAll(rows.value.map((row) => readRow('time_entries', row, (r) => [r.text('task_id'), Math.max(0, r.int('ms'))] as const))).map(
			(entries) => new Map(entries)
		);
	}

	async findLatestStopped(): AsyncResult<TimeEntry | null, StorageError> {
		const rows = await this.db.select(
			`SELECT ${COLUMNS} FROM time_entries WHERE deleted_at IS NULL AND ended_at IS NOT NULL ORDER BY ended_at DESC, id DESC LIMIT 1`
		);
		if (rows.isErr()) return err(rows.error);
		const row = rows.value[0];
		return row === undefined ? ok(null) : toTimeEntry(row);
	}

	async remove(entry: TimeEntry): AsyncResult<void, StorageError | NotFoundError> {
		const result = await this.db.transaction([
			{
				sql: 'UPDATE time_entries SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ? AND deleted_at IS NULL',
				params: [entry.updatedAt.epochMs, entry.updatedAt.epochMs, entry.id.value],
				expectChanges: 1
			},
			...this.events.statements(entry.domainEvents)
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('TimeEntry', entry.id.value)));
	}

	private async query(where: string, params: readonly SqlValue[]): AsyncResult<readonly TimeEntry[], StorageError> {
		const rows = await this.db.select(
			`SELECT ${COLUMNS} FROM time_entries WHERE deleted_at IS NULL AND (${where}) ORDER BY started_at, id`,
			params
		);
		if (rows.isErr()) return err(rows.error);
		return combineAll(rows.value.map(toTimeEntry));
	}
}

function toTimeEntry(row: SqlRow): Result<TimeEntry, StorageError> {
	return readRow('time_entries', row, (r) => ({
		id: r.text('id'),
		taskId: r.text('task_id'),
		startedAt: r.int('started_at'),
		endedAt: r.intOrNull('ended_at'),
		source: r.text('source'),
		note: r.textOrNull('note'),
		updatedAt: r.int('updated_at')
	})).andThen((raw) => {
		const corrupt = (message: string) => new StorageError(`corrupt time entry ${raw.id}: ${message}`);
		if (!isSource(raw.source)) return err(corrupt(`unknown source "${raw.source}"`));
		const source = raw.source;
		return combine([
			TimeEntryId.of(raw.id),
			TaskId.of(raw.taskId),
			Instant.fromEpochMs(raw.startedAt),
			parseNullable(raw.endedAt, Instant.fromEpochMs),
			Instant.fromEpochMs(raw.updatedAt)
		])
			.andThen(([id, taskId, startedAt, endedAt, updatedAt]) =>
				TimeEntry.reconstitute({ id, taskId, startedAt, endedAt, source, note: raw.note, updatedAt })
			)
			.mapErr((e) => corrupt(e.message));
	});
}

function isSource(value: string): value is TimeEntrySource {
	return (TIME_ENTRY_SOURCES as readonly string[]).includes(value);
}
