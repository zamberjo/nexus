import { combineAll, err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { Instant } from '#core/shared/time';
import type { TaskId } from '#core/domain/task/task-id';
import type { RemoteFields, RemoteFieldsStore } from '#core/application/ports/remote-fields';
import { readRow } from './row-reader';
import type { SqlDatabase } from './sql-database';

/** `RemoteFieldsStore` sobre `task_remote_fields`. */
export class SqliteRemoteFields implements RemoteFieldsStore {
	constructor(private readonly db: SqlDatabase) {}

	async load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, RemoteFields>, StorageError> {
		if (taskIds.length === 0) return ok(new Map());
		const rows = await this.db.select(
			`SELECT task_id, status_option_id, estimate_minutes, issue_closed, priority_option_id FROM task_remote_fields
			 WHERE task_id IN (SELECT value FROM json_each(?))`,
			[JSON.stringify(taskIds.map((id) => id.value))]
		);
		if (rows.isErr()) return err(rows.error);
		return combineAll(
			rows.value.map((row) =>
				readRow('task_remote_fields', row, (r) => [
					r.text('task_id'),
					{
						statusOptionId: r.textOrNull('status_option_id'),
						estimateMinutes: r.intOrNull('estimate_minutes'),
						issueClosed: r.intOrNull('issue_closed') === null ? null : r.intOrNull('issue_closed') === 1,
						priorityOptionId: r.textOrNull('priority_option_id')
					}
				] as const)
			)
		).map((entries) => new Map(entries));
	}

	async save(taskId: TaskId, fields: RemoteFields, at: Instant): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO task_remote_fields (task_id, status_option_id, estimate_minutes, issue_closed, priority_option_id, synced_at) VALUES (?, ?, ?, ?, ?, ?)
				      ON CONFLICT (task_id) DO UPDATE SET status_option_id = excluded.status_option_id,
				        estimate_minutes = excluded.estimate_minutes, issue_closed = excluded.issue_closed,
				        priority_option_id = excluded.priority_option_id, synced_at = excluded.synced_at`,
				params: [taskId.value, fields.statusOptionId, fields.estimateMinutes, fields.issueClosed === null ? null : fields.issueClosed ? 1 : 0, fields.priorityOptionId, at.epochMs]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}
