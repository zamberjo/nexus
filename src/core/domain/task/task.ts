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
	/** `null`: a purely local task with no GitHub issue. */
	readonly github: GitHubLink | null;
	/** `null`: the task is not in any GitHub Project column. */
	readonly kanbanColumn: KanbanColumn | null;
	readonly priority: TaskPriority;
	/** `null`: not estimated yet (not the same as a 0-minute estimate). */
	readonly estimate: DurationMinutes | null;
	readonly dueDate: LocalDate | null;
	readonly linkedPullRequests: readonly LinkedPullRequest[];
	/** The GitHub issue's labels, assignees and comments; `IssueDetails.NONE` if local. */
	readonly details: IssueDetails;
	/** `null` while the task is open. The only source of truth for "completed". */
	readonly completedAt: Instant | null;
	readonly createdAt: Instant;
	readonly updatedAt: Instant;
}

type EventOf<T extends TaskEvent['type']> = Extract<TaskEvent, { type: T }>;

/**
 * `Task` aggregate root. Either a local task or the mirror of a GitHub issue
 * (with its Kanban column and linked PRs).
 *
 * Invariants:
 * - A task has a Kanban column only if its issue is an item of a GitHub Project.
 * - Only a task linked to an issue can have linked PRs, with no duplicates.
 * - `updatedAt >= createdAt`.
 */
export class Task extends Entity<TaskId> {
	private constructor(
		private readonly props: TaskProps,
		readonly domainEvents: readonly TaskEvent[]
	) {
		super();
	}

	/** Creates a new task. Used by `TaskFactory`, which supplies the id and clock. */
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

	/** Rebuilds from storage: checks invariants and emits no events. */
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

	// ── Reads ──────────────────────────────────────────────────────────────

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

	// ── Transitions (each returns a new instance) ──────────────────────────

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
		// Same option under another name (renamed on GitHub): keep the new name.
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
	 * Updates the link of a task that already points to this issue, e.g. the
	 * issue was added to a project and now has an item. Never changes the issue.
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
	 * Links a PR, or updates its state if already linked. A payload older than
	 * the one we have is ignored (keeps the sync idempotent).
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

	/** Copies labels, assignees and comments from GitHub. Returns the same task when nothing changed. */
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
	 * Takes the task out of Nexus (e.g. its issue no longer passes the
	 * project's filter). Persistence stores it as a tombstone: its time entries
	 * are kept and `restore` brings it back as it was.
	 */
	remove(reason: string, at: Instant): Task {
		return this.next({}, at, 'TaskRemoved', { reason });
	}

	/** Brings back a task taken out with `remove`. */
	restore(at: Instant): Task {
		return this.next({}, at, 'TaskRestored', {});
	}

	/** Copy without pending events, once they have been published. */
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
		// `updatedAt` never goes back, even if the system clock does.
		const updatedAt = at.isAfter(this.updatedAt) ? at : this.updatedAt;
		return new Task({ ...this.props, ...changes, updatedAt }, [...this.domainEvents, event]);
	}
}

function sameNullable<T extends { equals(other: T): boolean }>(a: T | null, b: T | null): boolean {
	return a === null || b === null ? a === b : a.equals(b);
}
