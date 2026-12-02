import { err, type AsyncResult } from '../../shared/result';
import { NotFoundError, type BrowserOpenError, type StorageError, type ValidationError } from '../../shared/errors';
import { TaskNotLinkedToIssueError } from '../../domain/task/errors';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { ExternalBrowserPort } from '../ports/external-browser';
import { loadTask } from '../loaders';

export interface OpenOnGitHubInput {
	readonly taskId: string;
	/** Número de una PR vinculada a la tarea; `null` abre la issue. */
	readonly pullRequestNumber: number | null;
}

/** Abre en el navegador la issue de una tarea, o una de sus PRs vinculadas. */
export class OpenOnGitHub {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly browser: ExternalBrowserPort
	) {}

	async execute(input: OpenOnGitHubInput): AsyncResult<void, ValidationError | StorageError | NotFoundError | TaskNotLinkedToIssueError | BrowserOpenError> {
		const task = await loadTask(this.tasks, input.taskId);
		if (task.isErr()) return err(task.error);
		const github = task.value.github;
		if (github === null) return err(new TaskNotLinkedToIssueError(task.value.id.value));
		if (input.pullRequestNumber !== null) {
			const pr = task.value.linkedPullRequests.find((p) => p.ref.number.value === input.pullRequestNumber);
			if (pr === undefined) return err(new NotFoundError('LinkedPullRequest', String(input.pullRequestNumber)));
			return this.browser.open(pr.url);
		}
		return this.browser.open(`https://github.com/${github.issue.repository.slug}/issues/${github.issue.number.value}`);
	}
}
