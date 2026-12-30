import { combineAll, err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { TaskId } from '#core/domain/task/task-id';
import type { DescriptionEdit, DescriptionEditsStore } from '#core/application/ports/description-edits';
import { readRow } from './row-reader';
import type { SqlDatabase, SqlStatement } from './sql-database';

/** `DescriptionEditsStore` over `description_edits`. */
export class SqliteDescriptionEdits implements DescriptionEditsStore {
	constructor(private readonly db: SqlDatabase) {}

	async load(taskIds: readonly TaskId[]): AsyncResult<ReadonlyMap<string, DescriptionEdit>, StorageError> {
		if (taskIds.length === 0) return ok(new Map());
		const edits = await this.read('WHERE task_id IN (SELECT value FROM json_each(?))', [JSON.stringify(taskIds.map((id) => id.value))]);
		return edits.map((list) => new Map(list.map((e) => [e.taskId, e])));
	}

	unread(): AsyncResult<readonly DescriptionEdit[], StorageError> {
		return this.read('WHERE unread = 1 AND task_id IN (SELECT id FROM tasks WHERE deleted_at IS NULL) ORDER BY edited_at DESC', []);
	}

	async save(edits: readonly DescriptionEdit[]): AsyncResult<void, StorageError> {
		if (edits.length === 0) return ok(undefined);
		return this.write(
			edits.map((e) => ({
				sql: `INSERT INTO description_edits (task_id, edited_at, editor, unread) VALUES (?, ?, ?, ?)
				      ON CONFLICT (task_id) DO UPDATE SET edited_at = excluded.edited_at, editor = excluded.editor, unread = excluded.unread`,
				params: [e.taskId, e.editedAtEpochMs, e.editor, e.unread ? 1 : 0]
			}))
		);
	}

	markSeen(taskId: TaskId): AsyncResult<void, StorageError> {
		return this.write([{ sql: 'UPDATE description_edits SET unread = 0 WHERE task_id = ?', params: [taskId.value] }]);
	}

	private async read(where: string, params: (string | number)[]): AsyncResult<readonly DescriptionEdit[], StorageError> {
		const rows = await this.db.select(`SELECT task_id, edited_at, editor, unread FROM description_edits ${where}`, params);
		if (rows.isErr()) return err(rows.error);
		return combineAll(
			rows.value.map((row) =>
				readRow('description_edits', row, (r) => ({
					taskId: r.text('task_id'),
					editedAtEpochMs: r.intOrNull('edited_at'),
					editor: r.textOrNull('editor'),
					unread: r.int('unread') === 1
				}))
			)
		);
	}

	private async write(statements: SqlStatement[]): AsyncResult<void, StorageError> {
		const result = await this.db.transaction(statements);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}
