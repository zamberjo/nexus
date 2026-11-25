import { AppError } from '../shared/errors';

/** Se pidió arrancar el cronómetro de la tarea que ya lo tiene en marcha. */
export class TimerAlreadyRunningError extends AppError {
	readonly kind = 'TimerAlreadyRunningError' as const;
	constructor(readonly taskId: string) {
		super(`the timer of task ${taskId} is already running`);
	}
}

/** Se pidió parar el cronómetro y no hay ninguno en marcha. */
export class NoRunningTimerError extends AppError {
	readonly kind = 'NoRunningTimerError' as const;
	constructor() {
		super('there is no running timer');
	}
}
