import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import { TaskNotLinkedToIssueError } from '../../domain/task/errors';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { GitHubError, GitHubPort, RecentPullRequest } from '../ports/github';
import type { SyncScopeStore } from '../ports/sync-scope';
import { loadTask } from '../loaders';

/** The user's recent PRs from any repository in the sync scope, to link one to the task. */
export class ListRecentPullRequests {
	constructor(
		private readonly github: GitHubPort,
		private readonly scopes: SyncScopeStore
	) {}

	async execute(): AsyncResult<readonly RecentPullRequest[], GitHubError | StorageError> {
		const scope = await this.scopes.load();
		if (scope.isErr()) return err(scope.error);
		return (await this.github.recentPullRequests()).map((prs) => prs.filter((pr) => scope.value.includes(pr.repository)));
	}
}

/**
 * Links a PR to the task's issue: GitHub lists it under «Development» and
 * closes the issue when the PR is merged. The PR shows up on the task after
 * the next pull.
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
