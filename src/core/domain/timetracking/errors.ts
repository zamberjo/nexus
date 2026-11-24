import { AppError } from '../../shared/errors';

/** Se intentó detener una entrada de tiempo que ya estaba cerrada. */
export class TimeEntryAlreadyStoppedError extends AppError {
	readonly kind = 'TimeEntryAlreadyStoppedError' as const;
	constructor(readonly timeEntryId: string) {
		super(`time entry ${timeEntryId} is already stopped`);
	}
}

/** Se intentó editar manualmente una entrada que sigue corriendo. */
export class TimeEntryStillRunningError extends AppError {
	readonly kind = 'TimeEntryStillRunningError' as const;
	constructor(readonly timeEntryId: string) {
		super(`time entry ${timeEntryId} is still running; stop it before editing`);
	}
}

/** Una imputación manual debe tener duración positiva. */
export class EmptyTimeEntryError extends AppError {
	readonly kind = 'EmptyTimeEntryError' as const;
	constructor() {
		super('a manual time entry must last at least one minute');
	}
}
