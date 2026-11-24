import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

export const PRIORITY_LEVELS = ['none', 'low', 'medium', 'high', 'urgent'] as const;
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];

/** Prioridad local de la tarea. `rank` crece con la urgencia (none = 0, urgent = 4). */
export class TaskPriority extends ValueObject<{ level: PriorityLevel }> {
	static readonly NONE = new TaskPriority('none');

	private constructor(level: PriorityLevel) {
		super({ level });
	}

	static of(level: string): Result<TaskPriority, ValidationError> {
		const found = PRIORITY_LEVELS.find((l) => l === level);
		if (found === undefined) {
			return err(new ValidationError('priority', `must be one of ${PRIORITY_LEVELS.join(', ')}`));
		}
		return ok(new TaskPriority(found));
	}

	get level(): PriorityLevel {
		return this.props.level;
	}

	get rank(): number {
		return PRIORITY_LEVELS.indexOf(this.level);
	}

	override toString(): string {
		return this.level;
	}
}
