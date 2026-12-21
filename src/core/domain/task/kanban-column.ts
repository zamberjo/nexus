import { combine, err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

/**
 * Kanban column: an option of a GitHub Project v2 single-select *Status*
 * field. Its real identity is `optionId`; `name` is what's shown and can be
 * renamed on GitHub without the column changing.
 */
export class KanbanColumn extends ValueObject<{ optionId: string; name: string }> {
	private constructor(optionId: string, name: string) {
		super({ optionId, name });
	}

	static of(optionId: string, name: string): Result<KanbanColumn, ValidationError> {
		return combine([
			nonEmpty('kanbanColumn.optionId', optionId),
			nonEmpty('kanbanColumn.name', name)
		]).map(([id, n]) => new KanbanColumn(id, n));
	}

	get optionId(): string {
		return this.props.optionId;
	}

	get name(): string {
		return this.props.name;
	}

	/** Two columns are the same if they point to the same option, even if its name changed. */
	override equals(other: KanbanColumn | null): boolean {
		return other !== null && other.optionId === this.optionId;
	}

	override toString(): string {
		return this.name;
	}
}

function nonEmpty(field: string, value: string): Result<string, ValidationError> {
	const trimmed = value.trim();
	return trimmed.length === 0 ? err(new ValidationError(field, 'cannot be empty')) : ok(trimmed);
}
