import { err, ok, type AsyncResult } from '../../shared/result';
import type { EmptyTimeEntryError, TimeEntryAlreadyStoppedError } from '../../domain/timetracking/errors';
import { Instant } from '../../shared/time';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { TimeEntryRepository } from '../../domain/timetracking/time-entry-repository';
import type { SystemIdlePort } from '../ports/system-idle';
import type { LogManualTime } from './log-manual-time';
import type { StartTimer, StartTimerError } from './start-timer';

/** Cuánto lleva el sistema sin actividad (`null` si no se puede saber aquí). */
export class ReadSystemIdle {
	constructor(private readonly idle: SystemIdlePort) {}

	execute(): AsyncResult<number | null, StorageError> {
		return this.idle.idleMs();
	}
}

/**
 * Qué se hizo en un rato sin actividad: se siguió con lo que estaba en marcha
 * (`keep`), fue un descanso (`break`) o se dedicó a otra tarea (`assign`).
 */
export type IdleResolution = { readonly kind: 'keep' } | { readonly kind: 'break' } | { readonly kind: 'assign'; readonly taskId: string };

export interface ResolveIdlePeriodInput {
	readonly fromEpochMs: number;
	readonly toEpochMs: number;
	readonly resolution: IdleResolution;
}

type ResolveError = ValidationError | StorageError | NotFoundError | TimeEntryAlreadyStoppedError | EmptyTimeEntryError | StartTimerError;

/**
 * Resuelve un rato sin actividad (`from`–`to`). Si había un cronómetro en
 * marcha desde antes de `from`, un descanso o una tarea distinta lo cortan en
 * `from` y lo vuelven a arrancar ahora en la misma tarea: el rato inactivo
 * deja de contarle. Con `assign`, ese rato se imputa como bloque manual a la
 * tarea elegida.
 */
export class ResolveIdlePeriod {
	constructor(
		private readonly timeEntries: TimeEntryRepository,
		private readonly startTimer: StartTimer,
		private readonly logManual: LogManualTime
	) {}

	async execute(input: ResolveIdlePeriodInput): AsyncResult<void, ResolveError> {
		if (input.resolution.kind === 'keep') return ok(undefined);
		const from = Instant.fromEpochMs(input.fromEpochMs);
		if (from.isErr()) return err(from.error);

		const running = await this.timeEntries.findRunning();
		if (running.isErr()) return err(running.error);
		const cut = running.value !== null && running.value.startedAt.epochMs < input.fromEpochMs ? running.value : null;
		if (cut !== null) {
			const stopped = cut.stop(from.value);
			if (stopped.isErr()) return err(stopped.error);
			const saved = await this.timeEntries.update(stopped.value);
			if (saved.isErr()) return err(saved.error);
		}

		if (input.resolution.kind === 'assign') {
			const logged = await this.logManual.execute({
				taskId: input.resolution.taskId,
				startedAtEpochMs: input.fromEpochMs,
				endedAtEpochMs: input.toEpochMs,
				note: 'tiempo sin actividad en el equipo'
			});
			if (logged.isErr()) return err(logged.error);
		}

		if (cut !== null) {
			const restarted = await this.startTimer.execute({ taskId: cut.taskId.value, note: null });
			if (restarted.isErr()) return err(restarted.error);
		}
		return ok(undefined);
	}
}
