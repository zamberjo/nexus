import { Entity } from '../../shared/entity';
import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { Instant, LocalDate } from '../../shared/time';
import type { DurationMinutes } from '../timetracking/duration-minutes';
import {
	TaskAlreadyCompletedError,
	TaskAlreadyLinkedToIssueError,
	TaskNotCompletedError,
	TaskNotInProjectError,
	TaskNotLinkedToIssueError
} from './errors';
import { TASK_AGGREGATE, type TaskEvent } from './events';
import type { GitHubLink, PullRequestRef } from './github-refs';
import type { IssueDetails } from './issue-details';
import type { KanbanColumn } from './kanban-column';
import type { LinkedPullRequest } from './linked-pull-request';
import type { TaskId } from './task-id';
import type { TaskPriority } from './task-priority';
import type { TaskTitle } from './task-title';

export interface TaskProps {
	readonly id: TaskId;
	readonly title: TaskTitle;
	/** `null`: tarea puramente local, sin issue de GitHub. */
	readonly github: GitHubLink | null;
	/** `null`: la tarea no está en ninguna columna de un GitHub Project. */
	readonly kanbanColumn: KanbanColumn | null;
	readonly priority: TaskPriority;
	/** `null`: aún sin estimar (distinto de una estimación de 0 minutos). */
	readonly estimate: DurationMinutes | null;
	readonly dueDate: LocalDate | null;
	readonly linkedPullRequests: readonly LinkedPullRequest[];
	/** Labels, asignados y comentarios de la issue en GitHub; `IssueDetails.NONE` si es local. */
	readonly details: IssueDetails;
	/** `null` mientras la tarea está abierta. Es la única fuente de verdad de "completada". */
	readonly completedAt: Instant | null;
	readonly createdAt: Instant;
	readonly updatedAt: Instant;
}

type EventOf<T extends TaskEvent['type']> = Extract<TaskEvent, { type: T }>;

/**
 * Agregado raíz `Task`. Puede ser una tarea local o el espejo de una issue de
 * GitHub (con su columna de Kanban y sus PRs vinculados).
 *
 * Invariantes:
 * - Una tarea solo tiene columna de Kanban si su issue es item de un GitHub Project.
 * - Solo una tarea vinculada a issue puede tener PRs vinculados, y sin duplicados.
 * - `updatedAt >= createdAt`.
 */
export class Task extends Entity<TaskId> {
	private constructor(
		private readonly props: TaskProps,
		readonly domainEvents: readonly TaskEvent[]
	) {
		super();
	}

	/** Alta de una tarea nueva. La usa `TaskFactory`, que resuelve id y reloj. */
	static create(props: TaskProps): Result<Task, ValidationError> {
		return Task.checkInvariants(props).map((valid) => {
			const created: EventOf<'TaskCreated'> = {
				type: 'TaskCreated',
				aggregateType: TASK_AGGREGATE,
				aggregateId: valid.id.value,
				occurredAt: valid.createdAt,
				payload: { title: valid.title.value, issue: valid.github?.issue.toString() ?? null }
			};
			return new Task(valid, [created]);
		});
	}

	/** Reconstrucción desde persistencia: valida invariantes y no emite eventos. */
	static reconstitute(props: TaskProps): Result<Task, ValidationError> {
		return Task.checkInvariants(props).map((valid) => new Task(valid, []));
	}

	private static checkInvariants(props: TaskProps): Result<TaskProps, ValidationError> {
		if (props.updatedAt.isBefore(props.createdAt)) {
			return err(new ValidationError('task.updatedAt', 'cannot be before createdAt'));
		}
		if (props.kanbanColumn !== null && props.github?.isInProject !== true) {
			return err(new ValidationError('task.kanbanColumn', 'requires the issue to be in a GitHub Project'));
		}
		if (props.linkedPullRequests.length > 0 && props.github === null) {
			return err(new ValidationError('task.linkedPullRequests', 'requires the task to be linked to an issue'));
		}
		const refs = props.linkedPullRequests.map((pr) => pr.ref);
		if (refs.some((ref, i) => refs.findIndex((r) => r.equals(ref)) !== i)) {
			return err(new ValidationError('task.linkedPullRequests', 'contains duplicates'));
		}
		return ok(props);
	}

	// ── Lectura ────────────────────────────────────────────────────────────

	get id(): TaskId {
		return this.props.id;
	}
	get title(): TaskTitle {
		return this.props.title;
	}
	get github(): GitHubLink | null {
		return this.props.github;
	}
	get kanbanColumn(): KanbanColumn | null {
		return this.props.kanbanColumn;
	}
	get priority(): TaskPriority {
		return this.props.priority;
	}
	get estimate(): DurationMinutes | null {
		return this.props.estimate;
	}
	get dueDate(): LocalDate | null {
		return this.props.dueDate;
	}
	get linkedPullRequests(): readonly LinkedPullRequest[] {
		return this.props.linkedPullRequests;
	}
	get details(): IssueDetails {
		return this.props.details;
	}
	get completedAt(): Instant | null {
		return this.props.completedAt;
	}
	get createdAt(): Instant {
		return this.props.createdAt;
	}
	get updatedAt(): Instant {
		return this.props.updatedAt;
	}
	get isCompleted(): boolean {
		return this.props.completedAt !== null;
	}

	// ── Transiciones (cada una devuelve una instancia nueva) ───────────────

	rename(title: TaskTitle, at: Instant): Task {
		if (title.equals(this.title)) return this;
		return this.next({ title }, at, 'TaskRenamed', { title: title.value });
	}

	estimateAs(estimate: DurationMinutes | null, at: Instant): Task {
		if (sameNullable(estimate, this.estimate)) return this;
		return this.next({ estimate }, at, 'TaskEstimated', { estimateMinutes: estimate?.minutes ?? null });
	}

	prioritize(priority: TaskPriority, at: Instant): Task {
		if (priority.equals(this.priority)) return this;
		return this.next({ priority }, at, 'TaskPrioritized', { priority: priority.level });
	}

	scheduleDueDate(dueDate: LocalDate | null, at: Instant): Task {
		if (sameNullable(dueDate, this.dueDate)) return this;
		return this.next({ dueDate }, at, 'TaskDueDateChanged', { dueDate: dueDate?.iso ?? null });
	}

	moveToColumn(column: KanbanColumn, at: Instant): Result<Task, TaskNotInProjectError> {
		if (this.github?.isInProject !== true) return err(new TaskNotInProjectError(this.id.value));
		// Misma opción con otro nombre (renombrada en GitHub): se guarda el nombre nuevo.
		if (column.equals(this.kanbanColumn) && column.name === this.kanbanColumn?.name) return ok(this);
		return ok(
			this.next({ kanbanColumn: column }, at, 'TaskMovedToColumn', {
				fromOptionId: this.kanbanColumn?.optionId ?? null,
				toOptionId: column.optionId,
				toName: column.name
			})
		);
	}

	linkToIssue(link: GitHubLink, at: Instant): Result<Task, TaskAlreadyLinkedToIssueError> {
		if (this.github !== null) {
			return err(new TaskAlreadyLinkedToIssueError(this.id.value, this.github.issue.toString()));
		}
		return ok(
			this.next({ github: link }, at, 'TaskLinkedToIssue', {
				issue: link.issue.toString(),
				projectItemId: link.projectItemId
			})
		);
	}

	/**
	 * Actualiza el vínculo de una tarea que ya apunta a esta issue: p. ej. la
	 * issue se ha añadido a un Project y ahora tiene item. No cambia de issue.
	 */
	relink(link: GitHubLink, at: Instant): Result<Task, TaskNotLinkedToIssueError | TaskAlreadyLinkedToIssueError> {
		if (this.github === null) return err(new TaskNotLinkedToIssueError(this.id.value));
		if (!link.issue.equals(this.github.issue)) {
			return err(new TaskAlreadyLinkedToIssueError(this.id.value, this.github.issue.toString()));
		}
		if (link.equals(this.github)) return ok(this);
		return ok(
			this.next({ github: link }, at, 'TaskLinkedToIssue', {
				issue: link.issue.toString(),
				projectItemId: link.projectItemId
			})
		);
	}

	/**
	 * Vincula un PR o actualiza su estado si ya estaba vinculado. Un payload
	 * más antiguo que el que ya tenemos se ignora (idempotencia del sync).
	 */
	linkPullRequest(pr: LinkedPullRequest, at: Instant): Result<Task, TaskNotLinkedToIssueError> {
		if (this.github === null) return err(new TaskNotLinkedToIssueError(this.id.value));
		const existing = this.linkedPullRequests.find((p) => p.equals(pr));
		if (existing !== undefined && !existing.shouldBeReplacedBy(pr)) return ok(this);
		const linkedPullRequests = [...this.linkedPullRequests.filter((p) => !p.equals(pr)), pr];
		return ok(
			this.next({ linkedPullRequests }, at, 'PullRequestLinked', {
				pullRequest: pr.ref.toString(),
				state: pr.state
			})
		);
	}

	/** Copia labels, asignados y comentarios de GitHub. Sin cambios, devuelve la misma tarea. */
	withIssueDetails(details: IssueDetails, at: Instant): Task {
		if (details.equals(this.details)) return this;
		return this.next({ details }, at, 'TaskIssueDetailsChanged', {
			labels: details.labels.map((l) => l.name),
			assignees: details.assignees,
			commentCount: details.commentCount
		});
	}

	unlinkPullRequest(ref: PullRequestRef, at: Instant): Task {
		if (!this.linkedPullRequests.some((p) => p.ref.equals(ref))) return this;
		const linkedPullRequests = this.linkedPullRequests.filter((p) => !p.ref.equals(ref));
		return this.next({ linkedPullRequests }, at, 'PullRequestUnlinked', { pullRequest: ref.toString() });
	}

	complete(at: Instant): Result<Task, TaskAlreadyCompletedError> {
		if (this.isCompleted) return err(new TaskAlreadyCompletedError(this.id.value));
		return ok(this.next({ completedAt: at }, at, 'TaskCompleted', {}));
	}

	reopen(at: Instant): Result<Task, TaskNotCompletedError> {
		if (!this.isCompleted) return err(new TaskNotCompletedError(this.id.value));
		return ok(this.next({ completedAt: null }, at, 'TaskReopened', {}));
	}

	/**
	 * Saca la tarea de Nexus (p. ej. su issue ya no pasa el filtro del
	 * Project). La persistencia la guarda como tombstone: sus entradas de
	 * tiempo se conservan y `restore` la recupera tal cual.
	 */
	remove(reason: string, at: Instant): Task {
		return this.next({}, at, 'TaskRemoved', { reason });
	}

	/** Vuelve a traer a Nexus una tarea quitada con `remove`. */
	restore(at: Instant): Task {
		return this.next({}, at, 'TaskRestored', {});
	}

	/** Copia sin eventos pendientes, tras haberlos publicado. */
	clearEvents(): Task {
		return this.domainEvents.length === 0 ? this : new Task(this.props, []);
	}

	private next<T extends TaskEvent['type']>(
		changes: Partial<TaskProps>,
		at: Instant,
		type: T,
		payload: EventOf<T>['payload']
	): Task {
		const event = {
			type,
			aggregateType: TASK_AGGREGATE,
			aggregateId: this.id.value,
			occurredAt: at,
			payload
		} as EventOf<T>;
		// `updatedAt` nunca retrocede aunque el reloj del sistema lo haga.
		const updatedAt = at.isAfter(this.updatedAt) ? at : this.updatedAt;
		return new Task({ ...this.props, ...changes, updatedAt }, [...this.domainEvents, event]);
	}
}

function sameNullable<T extends { equals(other: T): boolean }>(a: T | null, b: T | null): boolean {
	return a === null || b === null ? a === b : a.equals(b);
}
