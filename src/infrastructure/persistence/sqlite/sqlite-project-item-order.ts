import { err, ok, type AsyncResult } from '#core/shared/result';
import { StorageError } from '#core/shared/errors';
import type { ProjectItemOrderStore } from '#core/application/ports/project-item-order';
import { readRow } from './row-reader';
import type { SqlDatabase } from './sql-database';

/** `ProjectItemOrderStore` sobre `github_project_item_order`: una fila por Project con la lista de ids en JSON. */
export class SqliteProjectItemOrder implements ProjectItemOrderStore {
	constructor(private readonly db: SqlDatabase) {}

	async load(configId: string): AsyncResult<readonly string[], StorageError> {
		const rows = await this.db.select('SELECT item_ids FROM github_project_item_order WHERE config_id = ?', [configId]);
		if (rows.isErr()) return err(rows.error);
		const row = rows.value[0];
		if (row === undefined) return ok([]);
		return readRow('github_project_item_order', row, (r) => r.text('item_ids')).andThen((text) => {
			const ids: unknown = JSON.parse(text);
			return Array.isArray(ids) && ids.every((id) => typeof id === 'string') ? ok(ids as string[]) : err(new StorageError('corrupt row in github_project_item_order'));
		});
	}

	async save(configId: string, itemIds: readonly string[]): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: `INSERT INTO github_project_item_order (config_id, item_ids) VALUES (?, ?)
				      ON CONFLICT (config_id) DO UPDATE SET item_ids = excluded.item_ids`,
				params: [configId, JSON.stringify(itemIds)]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}
}
