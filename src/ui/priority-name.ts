import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
import type { Task } from '#core/domain/task/task';
import { PRIORITY_LABEL } from './inbox-query';

/**
 * Name of a task's priority: the GitHub option's name (P0, P1…) if its
 * Project has a priority field; otherwise Nexus's.
 */
export function priorityName(task: Task, projects: readonly GitHubProjectConfig[]): string {
	const config = task.github?.projectConfigId ? projects.find((p) => p.id.value === task.github?.projectConfigId) : undefined;
	const option = config?.priority.options.find((o) => o.level === task.priority.level);
	return option?.name ?? PRIORITY_LABEL[task.priority.level] ?? task.priority.level;
}
