import { AppError } from '../../shared/errors';

export class TaskAlreadyCompletedError extends AppError {
	readonly kind = 'TaskAlreadyCompletedError' as const;
	constructor(readonly taskId: string) {
		super(`task ${taskId} is already completed`);
	}
}

export class TaskNotCompletedError extends AppError {
	readonly kind = 'TaskNotCompletedError' as const;
	constructor(readonly taskId: string) {
		super(`task ${taskId} is not completed`);
	}
}

/** Mover de columna o escribir Custom Fields exige que la issue esté en un GitHub Project. */
export class TaskNotInProjectError extends AppError {
	readonly kind = 'TaskNotInProjectError' as const;
	constructor(readonly taskId: string) {
		super(`task ${taskId} is not an item of a GitHub Project`);
	}
}

/** Solo las tareas vinculadas a una issue pueden tener PRs vinculados. */
export class TaskNotLinkedToIssueError extends AppError {
	readonly kind = 'TaskNotLinkedToIssueError' as const;
	constructor(readonly taskId: string) {
		super(`task ${taskId} is not linked to a GitHub issue`);
	}
}

export class TaskAlreadyLinkedToIssueError extends AppError {
	readonly kind = 'TaskAlreadyLinkedToIssueError' as const;
	constructor(
		readonly taskId: string,
		readonly issue: string
	) {
		super(`task ${taskId} is already linked to ${issue}`);
	}
}
