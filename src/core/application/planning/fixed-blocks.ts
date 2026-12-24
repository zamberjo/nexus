import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { IdGeneratorPort } from '../../shared/id-generator';
import { FixedBlock, type FixedBlockProps } from '../../domain/planning/fixed-block';
import type { FixedBlockRepository } from '../../domain/planning/fixed-block-repository';

export class ListFixedBlocks {
	constructor(private readonly blocks: FixedBlockRepository) {}

	execute(): AsyncResult<readonly FixedBlock[], StorageError> {
		return this.blocks.all();
	}
}

export class AddFixedBlock {
	constructor(
		private readonly blocks: FixedBlockRepository,
		private readonly ids: IdGeneratorPort
	) {}

	async execute(input: Omit<FixedBlockProps, 'id'>): AsyncResult<FixedBlock, ValidationError | StorageError> {
		const block = FixedBlock.of({ ...input, id: this.ids.next() });
		if (block.isErr()) return err(block.error);
		const saved = await this.blocks.create(block.value);
		return saved.isErr() ? err(saved.error) : ok(block.value);
	}
}

export class RemoveFixedBlock {
	constructor(private readonly blocks: FixedBlockRepository) {}

	execute(id: string): AsyncResult<void, StorageError | NotFoundError> {
		return this.blocks.remove(id);
	}
}
