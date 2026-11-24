import { combine, err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

/**
 * Columna del Kanban: una opción del campo single-select *Status* de un
 * GitHub Project v2. La identidad real es `optionId`; `name` es lo que se
 * muestra y puede renombrarse en GitHub sin que la columna cambie.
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

	/** Dos columnas son la misma si apuntan a la misma opción, aunque haya cambiado el nombre. */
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
