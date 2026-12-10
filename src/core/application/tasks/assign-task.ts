import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import { TaskNotLinkedToIssueError } from '../../domain/task/errors';
import { IssueDetails } from '../../domain/task/issue-details';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import type { GitHubError, GitHubPort } from '../ports/github';
import { loadTask } from '../loaders';

/**
 * Cambia a quién está asignada la issue de una tarea. Se escribe en GitHub
 * en el momento (no espera a la sincronización) y, si sale bien, en la
 * tarea; la siguiente descarga lo confirma.
 */
export class AssignTask {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly github: GitHubPort,
		private readonly clock: ClockPort
	) {}

	async execute(input: {
		taskId: string;
		logins: readonly string[];
	}): AsyncResult<Task, ValidationError | StorageError | NotFoundError | TaskNotLinkedToIssueError | GitHubError> {
		const loaded = await loadTask(this.tasks, input.taskId);
		if (loaded.isErr()) return err(loaded.error);
		const task = loaded.value;
		if (task.github === null) return err(new TaskNotLinkedToIssueError(task.id.value));

		const next = [...new Set(input.logins.map((l) => l.trim()).filter((l) => l !== ''))];
		const current = task.details.assignees;
		const issueNodeId = task.github.issue.nodeId;
		const added = await this.github.addAssignees(issueNodeId, next.filter((l) => !current.includes(l)));
		if (added.isErr()) return err(added.error);
		const removed = await this.github.removeAssignees(issueNodeId, current.filter((l) => !next.includes(l)));
		if (removed.isErr()) return err(removed.error);

		const details = IssueDetails.of({ labels: task.details.labels, assignees: next, commentCount: task.details.commentCount, fields: task.details.fields });
		if (details.isErr()) return err(details.error);
		const updated = task.withIssueDetails(details.value, this.clock.now());
		if (updated === task) return ok(task);
		const saved = await this.tasks.update(updated);
		return saved.isErr() ? err(saved.error) : ok(updated.clearEvents());
	}
}
