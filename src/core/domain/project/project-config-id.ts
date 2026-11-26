import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

export class ProjectConfigId extends ValueObject<{ value: string }> {
	private constructor(value: string) {
		super({ value });
	}

	static of(value: string): Result<ProjectConfigId, ValidationError> {
		const trimmed = value.trim();
		if (trimmed.length === 0) return err(new ValidationError('projectConfigId', 'cannot be empty'));
		return ok(new ProjectConfigId(trimmed));
	}

	get value(): string {
		return this.props.value;
	}

	override toString(): string {
		return this.value;
	}
}
