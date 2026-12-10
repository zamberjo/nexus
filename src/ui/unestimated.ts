import type { Task } from '#core/domain/task/task';

/**
 * Tareas que piden estimación: abiertas, sin estimar y tuyas (las locales lo
 * son siempre; las de GitHub, si estás entre sus asignados). `viewer` es tu
 * login; sin cuenta conectada, solo cuentan las locales y las sin asignar.
 */
export function unestimatedTasks(tasks: readonly Task[], viewer: string | null): Task[] {
	return tasks.filter((t) => {
		if (t.isCompleted || t.estimate !== null) return false;
		if (t.github === null) return true;
		const assignees = t.details.assignees;
		if (viewer === null) return assignees.length === 0;
		return assignees.some((a) => a.toLowerCase() === viewer.toLowerCase());
	});
}
