import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

export class TaskId extends ValueObject<{ value: string }> {
	private constructor(value: string) {
		super({ value });
	}

	static of(value: string): Result<TaskId, ValidationError> {
		const trimmed = value.trim();
		if (trimmed.length === 0) return err(new ValidationError('taskId', 'cannot be empty'));
		return ok(new TaskId(trimmed));
	}

	get value(): string {
		return this.props.value;
	}

	override toString(): string {
		return this.value;
	}
}
