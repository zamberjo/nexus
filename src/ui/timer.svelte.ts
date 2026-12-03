import type { AppError } from '#core/shared/errors';
import type { Nexus } from '#infrastructure/di/container';
import { nexus } from './nexus';
import { notifyDataChanged } from './data-version.svelte';
import { syncAllProjects } from './sync-status.svelte';

export interface RunningTimer {
	readonly taskId: string;
	readonly title: string;
	readonly startedAtEpochMs: number;
}

/** Cronómetro en marcha, compartido por la barra superior y las vistas. */
export const timer = $state({ running: null as RunningTimer | null });

/** Vuelve a leer qué cronómetro está en marcha. */
export async function refreshTimer(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const view = await app.value.planning.dayView.execute(null);
	if (view.isErr()) return;
	const entry = view.value.runningEntry;
	if (entry === null) {
		timer.running = null;
		return;
	}
	const task = await app.value.tasks.get.execute(entry.taskId.value);
	timer.running = {
		taskId: entry.taskId.value,
		title: task.isOk() ? task.value.title.value : '',
		startedAtEpochMs: entry.startedAt.epochMs
	};
}

/** Arranca el cronómetro de una tarea (para el que corriera). */
export async function startTimer(taskId: string): Promise<AppError | null> {
	return act(async (app) => {
		const r = await app.timer.start.execute({ taskId, note: null });
		return r.isErr() ? r.error : null;
	});
}

/** Pausa: para el cronómetro en marcha. */
export async function pauseTimer(): Promise<AppError | null> {
	return act(async (app) => {
		const r = await app.timer.stop.execute();
		return r.isErr() ? r.error : null;
	});
}

/** Reanuda la última tarea cronometrada. */
export async function resumeTimer(): Promise<AppError | null> {
	return act(async (app) => {
		const r = await app.timer.resume.execute();
		return r.isErr() ? r.error : null;
	});
}

/** Pausa si corre, reanuda si no: lo que hace Ctrl+. */
export function toggleTimer(): Promise<AppError | null> {
	return timer.running === null ? resumeTimer() : pauseTimer();
}

async function act(action: (app: Nexus) => Promise<AppError | null>): Promise<AppError | null> {
	const app = await nexus();
	if (app.isErr()) return app.error;
	const failure = await action(app.value);
	await refreshTimer();
	notifyDataChanged();
	// Al cerrar o abrir un bloque se sube a GitHub: el tiempo (cerrado ya) y la columna si el flujo la ha movido.
	if (failure === null) void syncAllProjects();
	return failure;
}
