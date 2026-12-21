import { AppError } from '../../shared/errors';

/** Tried to stop a time entry that was already closed. */
export class TimeEntryAlreadyStoppedError extends AppError {
	readonly kind = 'TimeEntryAlreadyStoppedError' as const;
	constructor(readonly timeEntryId: string) {
		super(`time entry ${timeEntryId} is already stopped`);
	}
}

/** Tried to edit by hand an entry that is still running. */
export class TimeEntryStillRunningError extends AppError {
	readonly kind = 'TimeEntryStillRunningError' as const;
	constructor(readonly timeEntryId: string) {
		super(`time entry ${timeEntryId} is still running; stop it before editing`);
	}
}

/** A manual entry must have a positive duration. */
export class EmptyTimeEntryError extends AppError {
	readonly kind = 'EmptyTimeEntryError' as const;
	constructor() {
		super('a manual time entry must last at least one minute');
	}
}
