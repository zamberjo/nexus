import { AppError } from '../../shared/errors';

export class TaskAlreadyPlannedError extends AppError {
	readonly kind = 'TaskAlreadyPlannedError' as const;
	constructor(
		readonly taskId: string,
		readonly date: string
	) {
		super(`task ${taskId} is already planned for ${date}`);
	}
}

export class TaskNotPlannedError extends AppError {
	readonly kind = 'TaskNotPlannedError' as const;
	constructor(
		readonly taskId: string,
		readonly date: string
	) {
		super(`task ${taskId} is not planned for ${date}`);
	}
}
