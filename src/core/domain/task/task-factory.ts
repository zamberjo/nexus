import type { ClockPort } from '../../shared/clock';
import type { IdGeneratorPort } from '../../shared/id-generator';
import { parseNullable } from '../../shared/nullable';
import { combine, combineAll, type Result } from '../../shared/result';
import type { ValidationError } from '../../shared/errors';
import { Instant, LocalDate } from '../../shared/time';
import { DurationMinutes } from '../timetracking/duration-minutes';
import { GitHubIssueId, GitHubLink, PullRequestRef } from './github-refs';
import { KanbanColumn } from './kanban-column';
import { LinkedPullRequest, parseChecks, parsePullRequestState } from './linked-pull-request';
import { IssueDetails } from './issue-details';
import { Task } from './task';
import { TaskId } from './task-id';
import { TaskPriority } from './task-priority';
import type { LinkedPullRequestSnapshot, TaskSnapshot } from './task-snapshot';
import { TaskTitle } from './task-title';

/** Datos que aporta el usuario al crear una tarea local (Command Palette, quick-add). */
export interface NewTaskInput {
	readonly title: string;
	readonly priority: string | null;
	readonly estimateMinutes: number | null;
	readonly dueDate: string | null;
}

/** Una issue de GitHub ya validada, tal como llega al descargar un Project. */
export interface NewIssueTaskInput {
	readonly link: GitHubLink;
	readonly title: string;
	readonly column: KanbanColumn | null;
	readonly estimate: DurationMinutes | null;
	readonly closed: boolean;
	readonly details: IssueDetails;
}

/**
 * Construye tareas nuevas (resolviendo id y reloj) y reconstituye tareas
 * desde su snapshot persistido, validando todos los Value Objects y las
 * invariantes del agregado. Ningún adaptador instancia `Task` a mano.
 */
export class TaskFactory {
	constructor(
		private readonly ids: IdGeneratorPort,
		private readonly clock: ClockPort
	) {}

	create(input: NewTaskInput): Result<Task, ValidationError> {
		const now = this.clock.now();
		return combine([
			TaskId.of(this.ids.next()),
			TaskTitle.of(input.title),
			input.priority === null ? TaskPriority.of('none') : TaskPriority.of(input.priority),
			parseNullable(input.estimateMinutes, DurationMinutes.of),
			parseNullable(input.dueDate, LocalDate.parse)
		]).andThen(([id, title, priority, estimate, dueDate]) =>
			Task.create({
				id,
				title,
				github: null,
				kanbanColumn: null,
				priority,
				estimate,
				dueDate,
				linkedPullRequests: [],
				details: IssueDetails.NONE,
				completedAt: null,
				createdAt: now,
				updatedAt: now
			})
		);
	}

	/** Tarea espejo de una issue de GitHub (al descargar un Project). Una issue cerrada nace completada. */
	createFromIssue(input: NewIssueTaskInput): Result<Task, ValidationError> {
		const now = this.clock.now();
		return combine([TaskId.of(this.ids.next()), TaskTitle.of(input.title)]).andThen(([id, title]) =>
			Task.create({
				id,
				title,
				github: input.link,
				kanbanColumn: input.column,
				priority: TaskPriority.NONE,
				estimate: input.estimate,
				dueDate: null,
				linkedPullRequests: [],
				details: input.details,
				completedAt: input.closed ? now : null,
				createdAt: now,
				updatedAt: now
			})
		);
	}

	reconstitute(snapshot: TaskSnapshot): Result<Task, ValidationError> {
		return combine([
			TaskId.of(snapshot.id),
			TaskTitle.of(snapshot.title),
			parseNullable(snapshot.github, parseGitHubLink),
			parseNullable(snapshot.kanbanColumn, (c) => KanbanColumn.of(c.optionId, c.name)),
			TaskPriority.of(snapshot.priority),
			parseNullable(snapshot.estimateMinutes, DurationMinutes.of),
			parseNullable(snapshot.dueDate, LocalDate.parse),
			combineAll(snapshot.linkedPullRequests.map(parseLinkedPullRequest)),
			IssueDetails.of(snapshot.details),
			parseNullable(snapshot.completedAt, Instant.fromEpochMs),
			Instant.fromEpochMs(snapshot.createdAt),
			Instant.fromEpochMs(snapshot.updatedAt)
		]).andThen(
			([id, title, github, kanbanColumn, priority, estimate, dueDate, linkedPullRequests, details, completedAt, createdAt, updatedAt]) =>
				Task.reconstitute({
					id,
					title,
					github,
					kanbanColumn,
					priority,
					estimate,
					dueDate,
					linkedPullRequests,
					details,
					completedAt,
					createdAt,
					updatedAt
				})
		);
	}
}

function parseGitHubLink(github: NonNullable<TaskSnapshot['github']>): Result<GitHubLink, ValidationError> {
	return GitHubIssueId.of({
		repository: github.repository,
		number: github.issueNumber,
		nodeId: github.issueNodeId
	}).andThen((issue) => GitHubLink.of(issue, github.projectItemId, github.projectConfigId));
}

function parseLinkedPullRequest(pr: LinkedPullRequestSnapshot): Result<LinkedPullRequest, ValidationError> {
	return combine([
		PullRequestRef.of(pr.repository, pr.number),
		parsePullRequestState(pr.state),
		Instant.fromEpochMs(pr.remoteUpdatedAt),
		parseNullable(pr.checks, parseChecks)
	]).andThen(([ref, state, remoteUpdatedAt, checks]) =>
		LinkedPullRequest.create({ ref, nodeId: pr.nodeId, title: pr.title, url: pr.url, state, remoteUpdatedAt, branch: pr.branch, checks })
	);
}
