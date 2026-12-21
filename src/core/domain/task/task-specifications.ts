import { Specification } from '../../shared/specification';
import type { RepositoryRef } from './github-refs';
import type { Task } from './task';
import type { TaskId } from './task-id';

/**
 * Tasks linked to issue `#number`. If `repository` is `null` (the user
 * typed only `#123` in search), any repository matches.
 */
export class ByIssueNumberSpec extends Specification<Task> {
	constructor(
		readonly number: number,
		readonly repository: RepositoryRef | null
	) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		const issue = task.github?.issue;
		if (issue === undefined || issue.number.value !== this.number) return false;
		return this.repository === null || issue.repository.equals(this.repository);
	}
}

/** Tasks with linked PR `#number` (optionally in a given repository). */
export class ByPullRequestSpec extends Specification<Task> {
	constructor(
		readonly number: number,
		readonly repository: RepositoryRef | null
	) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		return task.linkedPullRequests.some(
			(pr) =>
				pr.ref.number.value === this.number &&
				(this.repository === null || pr.ref.repository.equals(this.repository))
		);
	}
}

/** Tasks in a given Kanban column, identified by its Status field option. */
export class ByKanbanStatusSpec extends Specification<Task> {
	constructor(readonly optionId: string) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		return task.kanbanColumn?.optionId === this.optionId;
	}
}

/** Tasks imported from a Nexus project (`GitHubLink.projectConfigId`). */
export class ByProjectConfigSpec extends Specification<Task> {
	constructor(readonly configId: string) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		return task.github?.projectConfigId === this.configId;
	}
}

export class OpenTaskSpec extends Specification<Task> {
	isSatisfiedBy(task: Task): boolean {
		return !task.isCompleted;
	}
}

/** Tasks whose id is in the list (e.g. those in a daily plan). */
export class ByTaskIdsSpec extends Specification<Task> {
	private readonly ids: ReadonlySet<string>;

	constructor(ids: readonly TaskId[]) {
		super();
		this.ids = new Set(ids.map((id) => id.value));
	}

	get values(): readonly string[] {
		return [...this.ids];
	}

	isSatisfiedBy(task: Task): boolean {
		return this.ids.has(task.id.value);
	}
}
