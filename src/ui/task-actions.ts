import type { AppError } from '#core/shared/errors';
import type { Nexus } from '#infrastructure/di/container';
import { nexus } from './nexus';
import { notifyDataChanged } from './data-version.svelte';
import { syncAllProjects } from './sync-status.svelte';
import { pauseTimer, startTimer, timer } from './timer.svelte';
import { showUndo } from './toasts.svelte';
import type { KanbanColumn } from '#core/domain/task/kanban-column';
import { t } from './i18n';

/**
 * Task actions shared by Hoy, Kanban, the detail and the palette. Each returns
 * the error to show, or `null`. After a change it notifies the views, and if
 * the change has to go up to GitHub (column, estimate, time) it starts a sync
 * without waiting for it.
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

/** Moves to another column; with `undo`, shows "Deshacer" to go back to the previous column. */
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

/** Logs `minutes` ending now. */
export const logMinutes = (taskId: string, minutes: number) =>
	run(async (app) => {
		const end = Date.now();
		return errorOf(await app.timer.logManual.execute({ taskId, startedAtEpochMs: end - minutes * 60_000, endedAtEpochMs: end, note: null }));
	}, true);

/** Starts the task's timer, or stops it if it was already this task's. */
export async function toggleTaskTimer(taskId: string): Promise<AppError | null> {
	// pauseTimer and startTimer already sync.
	return timer.running?.taskId === taskId ? pauseTimer() : startTimer(taskId);
}

export const planForDay = (taskIds: readonly string[], date: string | null) =>
	run(async (app) => errorOf(await app.planning.schedule.execute({ date, taskIds })), false);

/** Removes from the plan; undo puts it back in its position. */
export async function unplan(taskId: string, date: string | null, position: number | null = null) {
	const failure = await run(async (app) => errorOf(await app.planning.unschedule.execute({ date, taskId })), false);
	if (failure === null) {
		showUndo(t('shell.undo.unplanned'), async () => {
			if ((await planForDay([taskId], date)) === null && position !== null) await reorder(taskId, position, date);
		});
	}
	return failure;
}

/** Adds the task to a day's plan or moves it there from another day (`from`); undo puts it back. */
export async function planOn(taskId: string, from: string | null, to: string, message: string): Promise<AppError | null> {
	if (from === to) return null;
	const failure = await run(async (app) => errorOf(from === null ? await app.planning.schedule.execute({ date: to, taskIds: [taskId] }) : await app.planning.move.execute({ taskId, from, to })), false);
	if (failure === null) {
		showUndo(message, () =>
			run(async (app) => errorOf(from === null ? await app.planning.unschedule.execute({ date: to, taskId }) : await app.planning.move.execute({ taskId, from: to, to: from })), false)
		);
	}
	return failure;
}

export const reorder = (taskId: string, toIndex: number, date: string | null) =>
	run(async (app) => errorOf(await app.planning.reorder.execute({ date, taskId, toIndex })), false);

export const changeCapacity = (minutes: number, date: string | null) =>
	run(async (app) => errorOf(await app.planning.changeCapacity.execute({ date, minutes })), false);

const columnOf = async (app: Nexus, taskId: string) => (await app.tasks.get.execute(taskId)).map((task) => task.kanbanColumn).unwrapOr(null);

const undoComplete = (taskId: string, column: KanbanColumn | null) => run(async (app) => errorOf(await app.tasks.undoComplete.execute(taskId, column)), true);

/** Completes the task and shows "Deshacer" (reopen it in the column it was in). */
export async function completeTask(taskId: string, title: string | null = null) {
	let column: KanbanColumn | null = null;
	const failure = await run(async (app) => {
		column = await columnOf(app, taskId);
		return errorOf(await app.tasks.complete.execute(taskId));
	}, true);
	if (failure === null) showUndo(title === null ? t('shell.undo.completed') : t('shell.undo.completedTitle', { title }), () => undoComplete(taskId, column));
	return failure;
}

export const reopenTask = (taskId: string) => run(async (app) => errorOf(await app.tasks.reopen.execute(taskId)), true);

/** Creates a local task; returns its id or the error. */
export async function createTask(title: string): Promise<{ id: string } | { error: AppError }> {
	const app = await nexus();
	if (app.isErr()) return { error: app.error };
	const created = await app.value.tasks.create.execute({ title, priority: null, estimateMinutes: null, dueDate: null });
	notifyDataChanged();
	return created.isErr() ? { error: created.error } : { id: created.value.id.value };
}

/** Adds a time block by hand (`start`/`end` in epoch ms). */
export const logBlock = (taskId: string, start: number, end: number, note: string | null) =>
	run(async (app) => errorOf(await app.timer.logManual.execute({ taskId, startedAtEpochMs: start, endedAtEpochMs: end, note })), true);

export const adjustBlock = (entryId: string, start: number, end: number, note: string | null) =>
	run(async (app) => errorOf(await app.timer.adjust.execute({ entryId, startedAtEpochMs: start, endedAtEpochMs: end, note })), true);

/** Deletes a block; undo logs it again with the same start, end and note. */
export async function deleteBlock(entryId: string, restore: { taskId: string; start: number; end: number; note: string | null } | null = null) {
	const failure = await run(async (app) => errorOf(await app.timer.remove.execute(entryId)), true);
	if (failure === null && restore !== null) {
		showUndo(t('shell.undo.blockDeleted'), () => logBlock(restore.taskId, restore.start, restore.end, restore.note));
	}
	return failure;
}

/**
 * Changes priority, due date or title (fields not passed stay as they are).
 * Syncs if the priority changes (in a Project with a priority field, it is pushed).
 */
export const editTask = (taskId: string, changes: { priority?: string; dueDate?: string | null; title?: string }) =>
	run(async (app) => errorOf(await app.tasks.edit.execute({ taskId, ...changes })), changes.priority !== undefined);

/** Changes who the issue is assigned to (written to GitHub right away). */
export const assignTask = (taskId: string, logins: readonly string[]) =>
	run(async (app) => errorOf(await app.tasks.assign.execute({ taskId, logins })), false);

/** Completes several tasks; a single «Deshacer» reopens them all. */
export async function completeMany(taskIds: readonly string[]) {
	const columns = new Map<string, KanbanColumn | null>();
	const failure = await run(async (app) => {
		for (const taskId of taskIds) {
			columns.set(taskId, await columnOf(app, taskId));
			const failed = errorOf(await app.tasks.complete.execute(taskId));
			if (failed !== null) return failed;
		}
		return null;
	}, true);
	if (failure === null) {
		showUndo(t('shell.undo.completedMany', { count: taskIds.length }), async () => {
			for (const [taskId, column] of columns) await undoComplete(taskId, column);
		});
	}
	return failure;
}

/** Moves several tasks of the same Project to a column. */
export const moveMany = (taskIds: readonly string[], optionId: string) =>
	run(async (app) => {
		for (const taskId of taskIds) {
			const failed = errorOf(await app.tasks.moveToColumn.execute({ taskId, optionId }));
			if (failed !== null) return failed;
		}
		return null;
	}, true);

/** Opens the task's issue in the browser or, with `pullRequestNumber`, one of its PRs. */
export const openOnGitHub = (taskId: string, pullRequestNumber: number | null = null) =>
	run(async (app) => errorOf(await app.tasks.openOnGitHub.execute({ taskId, pullRequestNumber })), false);
