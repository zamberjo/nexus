import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

/** Label de una issue con su color de GitHub (hex sin `#`). */
export interface IssueLabel {
	readonly name: string;
	readonly color: string;
}

/** Campo del Project con valor (Sprint, Domains, Spent…), ya como texto. */
export interface ProjectFieldValue {
	readonly name: string;
	readonly value: string;
}

const HEX = /^[0-9a-f]{6}$/i;

/**
 * Contexto de GitHub de una issue que Nexus solo muestra (no lo edita):
 * labels, personas asignadas, número de comentarios y los demás campos del
 * Project (Sprint, Domains…). Una tarea local tiene
 * `IssueDetails.NONE`.
 */
export class IssueDetails extends ValueObject<{
	labels: readonly IssueLabel[];
	assignees: readonly string[];
	commentCount: number;
	fields: readonly ProjectFieldValue[];
}> {
	static readonly NONE = new IssueDetails([], [], 0, []);

	private constructor(labels: readonly IssueLabel[], assignees: readonly string[], commentCount: number, fields: readonly ProjectFieldValue[]) {
		super({ labels, assignees, commentCount, fields });
	}

	static of(input: {
		labels: readonly IssueLabel[];
		assignees: readonly string[];
		commentCount: number;
		fields?: readonly ProjectFieldValue[];
	}): Result<IssueDetails, ValidationError> {
		if (!Number.isSafeInteger(input.commentCount) || input.commentCount < 0) {
			return err(new ValidationError('issue.commentCount', 'must be a non-negative integer'));
		}
		for (const label of input.labels) {
			if (label.name.trim() === '') return err(new ValidationError('issue.labels', 'a label needs a name'));
			if (!HEX.test(label.color)) return err(new ValidationError('issue.labels', `invalid color "${label.color}"`));
		}
		if (input.assignees.some((a) => a.trim() === '')) return err(new ValidationError('issue.assignees', 'cannot be empty'));
		const fields = input.fields ?? [];
		if (fields.some((f) => f.name.trim() === '' || f.value.trim() === '')) return err(new ValidationError('issue.fields', 'a field needs a name and a value'));
		return ok(
			new IssueDetails(
				input.labels.map((l) => ({ name: l.name.trim(), color: l.color.toLowerCase() })),
				[...input.assignees],
				input.commentCount,
				fields.map((f) => ({ name: f.name.trim(), value: f.value.trim() }))
			)
		);
	}

	get labels(): readonly IssueLabel[] {
		return this.props.labels;
	}
	get assignees(): readonly string[] {
		return this.props.assignees;
	}
	get commentCount(): number {
		return this.props.commentCount;
	}
	get fields(): readonly ProjectFieldValue[] {
		return this.props.fields;
	}

	/** Igualdad por contenido: las listas se comparan elemento a elemento. */
	override equals(other: IssueDetails | null): boolean {
		return (
			other !== null &&
			other.commentCount === this.commentCount &&
			JSON.stringify(other.labels) === JSON.stringify(this.labels) &&
			JSON.stringify(other.assignees) === JSON.stringify(this.assignees)
		);
	}
}
