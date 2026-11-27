import type { DomainEvent } from '../../shared/domain-event';

export const TASK_AGGREGATE = 'Task';

export type TaskCreated = DomainEvent<'TaskCreated', { title: string; issue: string | null }>;
export type TaskRenamed = DomainEvent<'TaskRenamed', { title: string }>;
export type TaskEstimated = DomainEvent<'TaskEstimated', { estimateMinutes: number | null }>;
export type TaskPrioritized = DomainEvent<'TaskPrioritized', { priority: string }>;
export type TaskDueDateChanged = DomainEvent<'TaskDueDateChanged', { dueDate: string | null }>;
export type TaskMovedToColumn = DomainEvent<
	'TaskMovedToColumn',
	{ fromOptionId: string | null; toOptionId: string; toName: string }
>;
export type TaskLinkedToIssue = DomainEvent<'TaskLinkedToIssue', { issue: string; projectItemId: string | null }>;
export type PullRequestLinked = DomainEvent<'PullRequestLinked', { pullRequest: string; state: string }>;
export type PullRequestUnlinked = DomainEvent<'PullRequestUnlinked', { pullRequest: string }>;
export type TaskIssueDetailsChanged = DomainEvent<
	'TaskIssueDetailsChanged',
	{ labels: readonly string[]; assignees: readonly string[]; commentCount: number }
>;
export type TaskCompleted = DomainEvent<'TaskCompleted', Record<string, never>>;
export type TaskReopened = DomainEvent<'TaskReopened', Record<string, never>>;
export type TaskRemoved = DomainEvent<'TaskRemoved', { reason: string }>;
export type TaskRestored = DomainEvent<'TaskRestored', Record<string, never>>;

export type TaskEvent =
	| TaskCreated
	| TaskRenamed
	| TaskEstimated
	| TaskPrioritized
	| TaskDueDateChanged
	| TaskMovedToColumn
	| TaskLinkedToIssue
	| PullRequestLinked
	| PullRequestUnlinked
	| TaskIssueDetailsChanged
	| TaskCompleted
	| TaskReopened
	| TaskRemoved
	| TaskRestored;
