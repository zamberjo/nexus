import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import type { GitHubProjectConfig } from '../../domain/project/github-project-config';
import type { KanbanColumn } from '../../domain/task/kanban-column';
import type { Task } from '../../domain/task/task';
import type { TaskRepository } from '../../domain/task/task-repository';
import { ByProjectConfigSpec } from '../../domain/task/task-specifications';
import { loadConfig } from '../github/github-projects';
import type { ProjectItemOrderStore } from '../ports/project-item-order';

export interface KanbanBoard {
	/** Todos los Projects que sigue Nexus, para elegir tablero. */
	readonly projects: readonly GitHubProjectConfig[];
	readonly project: GitHubProjectConfig;
	/** Columnas en el orden de GitHub, cada una con sus tareas. */
	readonly columns: readonly { readonly column: KanbanColumn; readonly tasks: readonly Task[] }[];
	/** Tareas del Project con una opción de Status que Nexus no conoce o sin Status. */
	readonly withoutColumn: readonly Task[];
}

/**
 * Tablero de un Project: sus tareas agrupadas por columna. Sin `configId`
 * muestra el primer Project. `null` si Nexus no sigue ningún Project.
 */
export class GetKanbanBoard {
	constructor(
		private readonly configs: GitHubProjectConfigRepository,
		private readonly tasks: TaskRepository,
		private readonly itemOrder: ProjectItemOrderStore
	) {}

	async execute(configId: string | null): AsyncResult<KanbanBoard | null, ValidationError | StorageError | NotFoundError> {
		const projects = await this.configs.findAll();
		if (projects.isErr()) return err(projects.error);
		const first = projects.value[0];
		if (first === undefined) return ok(null);
		const project = configId === null ? ok(first) : await loadConfig(this.configs, configId);
		if (project.isErr()) return err(project.error);

		const found = await this.tasks.findMatching(new ByProjectConfigSpec(project.value.id.value));
		if (found.isErr()) return err(found.error);
		const order = await this.itemOrder.load(project.value.id.value);
		if (order.isErr()) return err(order.error);
		const tasks = sortLikeGitHub(found.value, order.value);
		const columns = project.value.columns.map((column) => ({
			column,
			tasks: tasks.filter((t) => t.kanbanColumn?.equals(column) === true)
		}));
		const withoutColumn = tasks.filter((t) => !columns.some((c) => c.tasks.includes(t)));
		return ok({ projects: projects.value, project: project.value, columns, withoutColumn });
	}
}

/**
 * Orden de las tarjetas como en GitHub: primero por prioridad (P0/urgente
 * arriba, sin prioridad al final) y, a igual prioridad, por su posición en el
 * Project. Lo que aún no tiene posición (recién creado) va detrás, por título.
 */
export function sortLikeGitHub(tasks: readonly Task[], itemOrder: readonly string[]): readonly Task[] {
	const position = new Map(itemOrder.map((id, i) => [id, i]));
	const pos = (t: Task) => position.get(t.github?.projectItemId ?? '') ?? Number.MAX_SAFE_INTEGER;
	return [...tasks].sort((a, b) => b.priority.rank - a.priority.rank || pos(a) - pos(b) || a.title.value.localeCompare(b.title.value));
}
