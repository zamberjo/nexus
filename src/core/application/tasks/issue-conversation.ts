import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { GitHubError, GitHubIssueConversation, GitHubPort } from '../ports/github';
import { loadTask } from '../loaders';

/**
 * Body and comments of a task's issue, fetched from GitHub when its detail
 * opens. They are not stored, so the latest is always shown. A local task
 * has none: `null`.
 */
export class GetIssueConversation {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly github: GitHubPort
	) {}

	async execute(taskId: string): AsyncResult<GitHubIssueConversation | null, ValidationError | StorageError | NotFoundError | GitHubError> {
		const task = await loadTask(this.tasks, taskId);
		if (task.isErr()) return err(task.error);
		const nodeId = task.value.github?.issue.nodeId ?? null;
		if (nodeId === null) return ok(null);
		return this.github.issueConversation(nodeId);
	}
}
