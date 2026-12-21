import { AppError } from '../shared/errors';

export class TimerAlreadyRunningError extends AppError {
	readonly kind = 'TimerAlreadyRunningError' as const;
	constructor(readonly taskId: string) {
		super(`the timer of task ${taskId} is already running`);
	}
}

export class NoRunningTimerError extends AppError {
	readonly kind = 'NoRunningTimerError' as const;
	constructor() {
		super('there is no running timer');
	}
}
