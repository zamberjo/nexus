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

/** Running timer, shared by the top bar and the views. */
export const timer = $state({ running: null as RunningTimer | null });

/** Rereads which timer is running. */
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

/** Starts a task's timer (stopping whichever was running). */
export async function startTimer(taskId: string): Promise<AppError | null> {
	return act(async (app) => {
		const r = await app.timer.start.execute({ taskId, note: null });
		return r.isErr() ? r.error : null;
	});
}

/** Pause: stops the running timer. */
export async function pauseTimer(): Promise<AppError | null> {
	return act(async (app) => {
		const r = await app.timer.stop.execute();
		return r.isErr() ? r.error : null;
	});
}

/** Resumes the last timed task. */
export async function resumeTimer(): Promise<AppError | null> {
	return act(async (app) => {
		const r = await app.timer.resume.execute();
		return r.isErr() ? r.error : null;
	});
}

/**
 * Task being viewed in detail (drawer `?task=` or `/tasks/<id>`), or `null`.
 * With one open, starting the timer without saying which starts that task's,
 * not the last one.
 */
export function focusedTaskId(): string | null {
	if (typeof location === 'undefined') return null;
	const url = new URL(location.href);
	return url.searchParams.get('task') ?? /^\/tasks\/([^/]+)/.exec(url.pathname)?.[1] ?? null;
}

/** With no timer running: starts the task open in detail, or resumes the last one. */
export function startFocusedOrResume(): Promise<AppError | null> {
	const focused = focusedTaskId();
	return focused === null ? resumeTimer() : startTimer(decodeURIComponent(focused));
}

/** Pauses if running; otherwise starts the open task or resumes the last one. This is Ctrl+. */
export function toggleTimer(): Promise<AppError | null> {
	return timer.running === null ? startFocusedOrResume() : pauseTimer();
}

async function act(action: (app: Nexus) => Promise<AppError | null>): Promise<AppError | null> {
	const app = await nexus();
	if (app.isErr()) return app.error;
	const failure = await action(app.value);
	await refreshTimer();
	notifyDataChanged();
	// Closing or opening a block pushes to GitHub: the time (now closed) and the column if the workflow moved it.
	if (failure === null) void syncAllProjects();
	return failure;
}
