import { combineAll, err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { Instant } from '#core/shared/time';
import type { TaskId } from '#core/domain/task/task-id';
import type { TimeSyncState, TimeSyncStateStore } from '#core/application/ports/time-sync-state';
import { readRow } from './row-reader';
import type { SqlDatabase } from './sql-database';

/** `TimeSyncStateStore` sobre `task_time_sync`. */
export class SqliteTimeSyncState implements TimeSyncStateStore {
	constructor(private readonly db: SqlDatabase) {}

	async load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, TimeSyncState>, StorageError> {
		if (taskIds.length === 0) return ok(new Map());
		const rows = await this.db.select(
			`SELECT task_id, baseline_minutes, last_synced_value FROM task_time_sync
			 WHERE task_id IN (SELECT value FROM json_each(?))`,
			[JSON.stringify(taskIds.map((id) => id.value))]
		);
		if (rows.isErr()) return err(rows.error);
		const states = combineAll(
			rows.value.map((row) =>
				readRow('task_time_sync', row, (r) => {
					const last = row['last_synced_value'];
					return [
						r.text('task_id'),
						{ baselineMinutes: r.int('baseline_minutes'), lastSyncedFieldValue: typeof last === 'number' ? last : null }
					] as const;
				})
			)
		);
		return states.map((entries) => new Map(entries));
	}

	async recordBaseline(taskId: TaskId, minutes: number): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: 'INSERT INTO task_time_sync (task_id, baseline_minutes) VALUES (?, ?) ON CONFLICT (task_id) DO NOTHING',
				params: [taskId.value, Math.max(0, Math.round(minutes))]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}

	async recordPushed(taskId: TaskId, fieldValue: number, minutes: number, at: Instant): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `UPDATE task_time_sync SET last_synced_value = ?, last_synced_minutes = ?, synced_at = ? WHERE task_id = ?`,
				params: [fieldValue, minutes, at.epochMs, taskId.value],
				expectChanges: 1
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(`no time sync state for task ${taskId.value}`)));
	}
}
