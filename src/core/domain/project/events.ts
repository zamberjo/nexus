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
	}
>;
export type GitHubProjectRemoved = DomainEvent<'GitHubProjectRemoved', { projectNodeId: string }>;

export type GitHubProjectConfigEvent = GitHubProjectConfigured | GitHubProjectRemoved;
