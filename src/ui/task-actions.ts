import type { AppError } from '#core/shared/errors';
import type { Nexus } from '#infrastructure/di/container';
import { nexus } from './nexus';
import { notifyDataChanged } from './data-version.svelte';
import { syncAllProjects } from './sync-status.svelte';
import { pauseTimer, startTimer, timer } from './timer.svelte';
import { showUndo } from './toasts.svelte';
import { t } from './i18n';

/**
 * Acciones sobre tareas que comparten Hoy, Kanban, el detalle y la paleta.
 * Cada una devuelve el error para mostrarlo, o `null`. Tras un cambio avisa
 * a las vistas, y si el cambio hay que subirlo a GitHub (columna,
 * estimación, tiempo) lanza una sincronización sin esperarla.
 */
type Action = (app: Nexus) => Promise<AppError | null>;

async function run(action: Action, sync: boolean): Promise<AppError | null> {
	const app = await nexus();
	if (app.isErr()) return app.error;
	const failure = await action(app.value);
	notifyDataChanged();
	if (failure === null && sync) void syncAllProjects();
	return failure;
}

const errorOf = (r: { isErr(): boolean; error?: unknown }): AppError | null => (r.isErr() ? (r.error as AppError) : null);

/** Mueve de columna; con `undo`, avisa con "Deshacer" para volver a la columna de antes. */
export async function moveTask(taskId: string, optionId: string, undo: { fromOptionId: string; toName: string } | null = null) {
	const failure = await run(async (app) => errorOf(await app.tasks.moveToColumn.execute({ taskId, optionId })), true);
	if (failure === null && undo !== null) showUndo(t('shell.undo.moved', { column: undo.toName }), () => moveTask(taskId, undo.fromOptionId));
	return failure;
}

export const setEstimate = (taskId: string, raw: string) =>
	run(async (app) => {
		const estimateMinutes = raw.trim() === '' ? null : Number(raw);
		return errorOf(await app.tasks.edit.execute({ taskId, estimateMinutes }));
	}, true);

/** Imputa `minutes` terminando ahora. */
export const logMinutes = (taskId: string, minutes: number) =>
	run(async (app) => {
		const end = Date.now();
		return errorOf(await app.timer.logManual.execute({ taskId, startedAtEpochMs: end - minutes * 60_000, endedAtEpochMs: end, note: null }));
	}, true);

/** Inicia el cronómetro de la tarea, o lo para si ya era el suyo. */
export async function toggleTaskTimer(taskId: string): Promise<AppError | null> {
	// pauseTimer y startTimer ya sincronizan.
	return timer.running?.taskId === taskId ? pauseTimer() : startTimer(taskId);
}

export const planForDay = (taskIds: readonly string[], date: string | null) =>
	run(async (app) => errorOf(await app.planning.schedule.execute({ date, taskIds })), false);

/** Quita del plan; deshacer la vuelve a poner en su posición. */
export async function unplan(taskId: string, date: string | null, position: number | null = null) {
	const failure = await run(async (app) => errorOf(await app.planning.unschedule.execute({ date, taskId })), false);
	if (failure === null) {
		showUndo(t('shell.undo.unplanned'), async () => {
			if ((await planForDay([taskId], date)) === null && position !== null) await reorder(taskId, position, date);
		});
	}
	return failure;
}

export const reorder = (taskId: string, toIndex: number, date: string | null) =>
	run(async (app) => errorOf(await app.planning.reorder.execute({ date, taskId, toIndex })), false);

export const changeCapacity = (minutes: number, date: string | null) =>
	run(async (app) => errorOf(await app.planning.changeCapacity.execute({ date, minutes })), false);

/** Completa la tarea y avisa con "Deshacer" (reabrirla). */
export async function completeTask(taskId: string, title: string | null = null) {
	const failure = await run(async (app) => errorOf(await app.tasks.complete.execute(taskId)), true);
	if (failure === null) showUndo(title === null ? t('shell.undo.completed') : t('shell.undo.completedTitle', { title }), () => reopenTask(taskId));
	return failure;
}

export const reopenTask = (taskId: string) => run(async (app) => errorOf(await app.tasks.reopen.execute(taskId)), true);

/** Crea una tarea local; devuelve su id o el error. */
export async function createTask(title: string): Promise<{ id: string } | { error: AppError }> {
	const app = await nexus();
	if (app.isErr()) return { error: app.error };
	const created = await app.value.tasks.create.execute({ title, priority: null, estimateMinutes: null, dueDate: null });
	notifyDataChanged();
	return created.isErr() ? { error: created.error } : { id: created.value.id.value };
}

/** Añade un bloque de tiempo a mano (`start`/`end` en epoch ms). */
export const logBlock = (taskId: string, start: number, end: number, note: string | null) =>
	run(async (app) => errorOf(await app.timer.logManual.execute({ taskId, startedAtEpochMs: start, endedAtEpochMs: end, note })), true);

export const adjustBlock = (entryId: string, start: number, end: number, note: string | null) =>
	run(async (app) => errorOf(await app.timer.adjust.execute({ entryId, startedAtEpochMs: start, endedAtEpochMs: end, note })), true);

/** Borra un bloque; deshacer lo vuelve a imputar con el mismo inicio, fin y nota. */
export async function deleteBlock(entryId: string, restore: { taskId: string; start: number; end: number; note: string | null } | null = null) {
	const failure = await run(async (app) => errorOf(await app.timer.remove.execute(entryId)), true);
	if (failure === null && restore !== null) {
		showUndo(t('shell.undo.blockDeleted'), () => logBlock(restore.taskId, restore.start, restore.end, restore.note));
	}
	return failure;
}

/** Cambia prioridad, fecha límite o título (los campos que no se pasan no cambian). */
/** Edita la tarea; si cambia la prioridad se sincroniza (en un Project con campo de prioridad, se sube). */
export const editTask = (taskId: string, changes: { priority?: string; dueDate?: string | null; title?: string }) =>
	run(async (app) => errorOf(await app.tasks.edit.execute({ taskId, ...changes })), changes.priority !== undefined);

/** Cambia a quién está asignada la issue (se escribe en GitHub en el momento). */
export const assignTask = (taskId: string, logins: readonly string[]) =>
	run(async (app) => errorOf(await app.tasks.assign.execute({ taskId, logins })), false);

/** Completa varias tareas; un solo «Deshacer» las reabre todas. */
export async function completeMany(taskIds: readonly string[]) {
	const failure = await run(async (app) => {
		for (const taskId of taskIds) {
			const failed = errorOf(await app.tasks.complete.execute(taskId));
			if (failed !== null) return failed;
		}
		return null;
	}, true);
	if (failure === null) {
		showUndo(t('shell.undo.completedMany', { count: taskIds.length }), async () => {
			for (const taskId of taskIds) await reopenTask(taskId);
		});
	}
	return failure;
}

/** Mueve varias tareas del mismo Project a una columna. */
export const moveMany = (taskIds: readonly string[], optionId: string) =>
	run(async (app) => {
		for (const taskId of taskIds) {
			const failed = errorOf(await app.tasks.moveToColumn.execute({ taskId, optionId }));
			if (failed !== null) return failed;
		}
		return null;
	}, true);

/** Abre en el navegador la issue de la tarea o, con `pullRequestNumber`, una de sus PRs. */
export const openOnGitHub = (taskId: string, pullRequestNumber: number | null = null) =>
	run(async (app) => errorOf(await app.tasks.openOnGitHub.execute({ taskId, pullRequestNumber })), false);
