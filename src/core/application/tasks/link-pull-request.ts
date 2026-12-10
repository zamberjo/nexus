import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import { TaskNotLinkedToIssueError } from '../../domain/task/errors';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { GitHubError, GitHubPort, RecentPullRequest } from '../ports/github';
import { loadTask } from '../loaders';

/** Tus PRs recientes de cualquier repositorio, para vincular una a la tarea. */
export class ListRecentPullRequests {
	constructor(private readonly github: GitHubPort) {}

	execute(): AsyncResult<readonly RecentPullRequest[], GitHubError> {
		return this.github.recentPullRequests();
	}
}

/**
 * Vincula una PR a la issue de la tarea: GitHub la enlaza en «Development»
 * y la issue se cierra al mergearla. La PR aparece en la tarea con la
 * siguiente descarga.
 */
export class LinkPullRequestToTask {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly github: GitHubPort
	) {}

	async execute(taskId: string, pullRequestNodeId: string): AsyncResult<void, ValidationError | StorageError | NotFoundError | TaskNotLinkedToIssueError | GitHubError> {
		const task = await loadTask(this.tasks, taskId);
		if (task.isErr()) return err(task.error);
		const github = task.value.github;
		if (github === null) return err(new TaskNotLinkedToIssueError(task.value.id.value));
		const linked = await this.github.linkPullRequestToIssue(pullRequestNodeId, `${github.issue.repository.slug}#${github.issue.number.value}`);
		return linked.isErr() ? err(linked.error) : ok(undefined);
	}
}
