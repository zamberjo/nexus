import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

/** GitHub limita los títulos de issue a 256 caracteres; usamos el mismo tope. */
const MAX_LENGTH = 256;

export class TaskTitle extends ValueObject<{ value: string }> {
	private constructor(value: string) {
		super({ value });
	}

	static of(raw: string): Result<TaskTitle, ValidationError> {
		const value = raw.trim().replace(/\s+/g, ' ');
		if (value.length === 0) return err(new ValidationError('title', 'cannot be empty'));
		if (value.length > MAX_LENGTH) {
			return err(new ValidationError('title', `cannot exceed ${MAX_LENGTH} characters`));
		}
		return ok(new TaskTitle(value));
	}

	get value(): string {
		return this.props.value;
	}

	override toString(): string {
		return this.value;
	}
}
