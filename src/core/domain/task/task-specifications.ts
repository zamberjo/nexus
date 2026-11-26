import { Specification } from '../../shared/specification';
import type { RepositoryRef } from './github-refs';
import type { Task } from './task';
import type { TaskId } from './task-id';

/**
 * Tareas vinculadas a la issue `#number`. Si `repository` es `null` (el
 * usuario escribió solo `#123` en la búsqueda) vale cualquier repositorio.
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

/** Tareas con un PR vinculado `#number` (opcionalmente en un repositorio concreto). */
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

/** Tareas en una columna concreta del Kanban, identificada por la opción del campo Status. */
export class ByKanbanStatusSpec extends Specification<Task> {
	constructor(readonly optionId: string) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		return task.kanbanColumn?.optionId === this.optionId;
	}
}

/** Tareas importadas de un Project de Nexus (`GitHubLink.projectConfigId`). */
export class ByProjectConfigSpec extends Specification<Task> {
	constructor(readonly configId: string) {
		super();
	}

	isSatisfiedBy(task: Task): boolean {
		return task.github?.projectConfigId === this.configId;
	}
}

/** Tareas no completadas. */
export class OpenTaskSpec extends Specification<Task> {
	isSatisfiedBy(task: Task): boolean {
		return !task.isCompleted;
	}
}

/** Tareas cuyo id está en la lista (p. ej. las de un plan diario). */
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
