import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

/** Label de una issue con su color de GitHub (hex sin `#`). */
export interface IssueLabel {
	readonly name: string;
	readonly color: string;
}

const HEX = /^[0-9a-f]{6}$/i;

/**
 * Contexto de GitHub de una issue que Nexus solo muestra (no lo edita):
 * labels, personas asignadas y número de comentarios. Una tarea local tiene
 * `IssueDetails.NONE`.
 */
export class IssueDetails extends ValueObject<{
	labels: readonly IssueLabel[];
	assignees: readonly string[];
	commentCount: number;
}> {
	static readonly NONE = new IssueDetails([], [], 0);

	private constructor(labels: readonly IssueLabel[], assignees: readonly string[], commentCount: number) {
		super({ labels, assignees, commentCount });
	}

	static of(input: {
		labels: readonly IssueLabel[];
		assignees: readonly string[];
		commentCount: number;
	}): Result<IssueDetails, ValidationError> {
		if (!Number.isSafeInteger(input.commentCount) || input.commentCount < 0) {
			return err(new ValidationError('issue.commentCount', 'must be a non-negative integer'));
		}
		for (const label of input.labels) {
			if (label.name.trim() === '') return err(new ValidationError('issue.labels', 'a label needs a name'));
			if (!HEX.test(label.color)) return err(new ValidationError('issue.labels', `invalid color "${label.color}"`));
		}
		if (input.assignees.some((a) => a.trim() === '')) return err(new ValidationError('issue.assignees', 'cannot be empty'));
		return ok(
			new IssueDetails(
				input.labels.map((l) => ({ name: l.name.trim(), color: l.color.toLowerCase() })),
				[...input.assignees],
				input.commentCount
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
