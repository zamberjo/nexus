import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
import type { Task } from '#core/domain/task/task';
import { PRIORITY_LABEL } from './inbox-query';

/**
 * Cómo se llama la prioridad de una tarea: el nombre de la opción en GitHub
 * (P0, P1…) si su Project tiene campo de prioridad; si no, el de Nexus.
 */
export function priorityName(task: Task, projects: readonly GitHubProjectConfig[]): string {
	const config = task.github?.projectConfigId ? projects.find((p) => p.id.value === task.github?.projectConfigId) : undefined;
	const option = config?.priority.options.find((o) => o.level === task.priority.level);
	return option?.name ?? PRIORITY_LABEL[task.priority.level] ?? task.priority.level;
}
