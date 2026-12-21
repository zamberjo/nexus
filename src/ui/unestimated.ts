import type { Task } from '#core/domain/task/task';

/**
 * Tasks that need an estimate: open, unestimated and yours (local ones always
 * are; GitHub ones if you are among the assignees). `viewer` is your login;
 * with no account connected, only local and unassigned tasks count.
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
