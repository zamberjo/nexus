import { combineAll, err, type AsyncResult, type Result } from '#core/shared/result';
import { NotFoundError, StorageError } from '#core/shared/errors';
import type { ClockPort } from '#core/shared/clock';
import { FixedBlock } from '#core/domain/planning/fixed-block';
import type { FixedBlockRepository } from '#core/domain/planning/fixed-block-repository';
import { readRow } from '../row-reader';
import type { SqlDatabase, SqlRow } from '../sql-database';

export class SqliteFixedBlockRepository implements FixedBlockRepository {
	constructor(
		private readonly db: SqlDatabase,
		private readonly clock: ClockPort
	) {}

	async all(): AsyncResult<readonly FixedBlock[], StorageError> {
		const rows = await this.db.select('SELECT id, title, weekdays, start_minute, end_minute FROM fixed_blocks ORDER BY start_minute, end_minute, id', []);
		return rows.isErr() ? err(rows.error) : combineAll(rows.value.map(toFixedBlock));
	}

	async create(block: FixedBlock): AsyncResult<void, StorageError> {
		const result = await this.db.transaction([
			{
				sql: 'INSERT INTO fixed_blocks (id, title, weekdays, start_minute, end_minute, created_at) VALUES (?, ?, ?, ?, ?, ?)',
				params: [block.id, block.title, JSON.stringify(block.weekdays), block.startMinute, block.endMinute, this.clock.now().epochMs]
			}
		]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new StorageError(e.message)));
	}

	async remove(id: string): AsyncResult<void, StorageError | NotFoundError> {
		const result = await this.db.transaction([{ sql: 'DELETE FROM fixed_blocks WHERE id = ?', params: [id], expectChanges: 1 }]);
		return result.mapErr((e) => (e.kind === 'StorageError' ? e : new NotFoundError('FixedBlock', id)));
	}
}

function toFixedBlock(row: SqlRow): Result<FixedBlock, StorageError> {
	return readRow('fixed_blocks', row, (r) => ({
		id: r.text('id'),
		title: r.text('title'),
		// The schema checks that it is JSON.
		weekdays: JSON.parse(r.text('weekdays')) as number[],
		startMinute: r.int('start_minute'),
		endMinute: r.int('end_minute')
	})).andThen((props) => FixedBlock.of(props).mapErr((e) => new StorageError(`corrupt fixed block ${props.id}: ${e.message}`)));
}
