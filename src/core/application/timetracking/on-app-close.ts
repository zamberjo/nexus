import { err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { TimeEntryAlreadyStoppedError } from '../../domain/timetracking/errors';
import type { UserPreferencesPort } from '../ports/user-preferences';
import type { StopTimer } from './stop-timer';

/**
 * Runs on quit: if the preference says so, stops the running timer so it
 * doesn't keep counting with the app closed. Returns whether one was stopped.
 */
export class OnAppClose {
	constructor(
		private readonly preferences: UserPreferencesPort,
		private readonly stopTimer: StopTimer
	) {}

	async execute(): AsyncResult<{ readonly stoppedTimer: boolean }, StorageError | NotFoundError | ValidationError | TimeEntryAlreadyStoppedError> {
		const prefs = await this.preferences.load();
		if (prefs.isErr()) return err(prefs.error);
		if (!prefs.value.stopTimerOnClose) return ok({ stoppedTimer: false });
		const stopped = await this.stopTimer.execute();
		if (stopped.isOk()) return ok({ stoppedTimer: true });
		return stopped.error.kind === 'NoRunningTimerError' ? ok({ stoppedTimer: false }) : err(stopped.error);
	}
}
