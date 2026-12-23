import type { DomainEvent } from '../../shared/domain-event';

export const PROJECT_CONFIG_AGGREGATE = 'GitHubProjectConfig';

export type GitHubProjectConfigured = DomainEvent<
	'GitHubProjectConfigured',
	{
		projectNodeId: string;
		owner: string;
		number: number;
		statusFieldId: string;
		estimateFieldId: string | null;
		timeSpentFieldId: string | null;
		timeFieldUnit: string;
		columnOptionIds: readonly string[];
		onlyAssignedToMe: boolean;
		excludedColumnOptionIds: readonly string[];
	}
>;
export type GitHubProjectImportFilterChanged = DomainEvent<
	'GitHubProjectImportFilterChanged',
	{ onlyAssignedToMe: boolean; excludedColumnOptionIds: readonly string[] }
>;
export type GitHubProjectColumnsChanged = DomainEvent<
	'GitHubProjectColumnsChanged',
	{ columnOptionIds: readonly string[]; columnNames: readonly string[] }
>;
export type GitHubProjectWorkflowChanged = DomainEvent<
	'GitHubProjectWorkflowChanged',
	{
		onStartTimerOptionId: string | null;
		onCompleteOptionId: string | null;
		onReopenOptionId: string | null;
		roundingIncrementMinutes: number;
		minimumDeltaMinutes: number;
	}
>;
export type GitHubProjectPriorityChanged = DomainEvent<
	'GitHubProjectPriorityChanged',
	{ priorityFieldId: string | null; priorityOptionIds: readonly string[]; priorityNames: readonly string[] }
>;
export type GitHubProjectPulled = DomainEvent<'GitHubProjectPulled', { created: number; updated: number; removed: number }>;
export type GitHubProjectRemoved = DomainEvent<'GitHubProjectRemoved', { projectNodeId: string }>;

export type GitHubProjectConfigEvent =
	| GitHubProjectConfigured
	| GitHubProjectImportFilterChanged
	| GitHubProjectColumnsChanged
	| GitHubProjectWorkflowChanged
	| GitHubProjectPriorityChanged
	| GitHubProjectPulled
	| GitHubProjectRemoved;
