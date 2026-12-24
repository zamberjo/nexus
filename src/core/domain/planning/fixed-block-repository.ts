import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { FixedBlock } from './fixed-block';

export interface FixedBlockRepository {
	all(): AsyncResult<readonly FixedBlock[], StorageError>;
	create(block: FixedBlock): AsyncResult<void, StorageError>;
	remove(id: string): AsyncResult<void, StorageError | NotFoundError>;
}
