import type { AppError } from '#core/shared/errors';
import type { Task } from '#core/domain/task/task';
import { notifyDesktop } from '#infrastructure/desktop/notifications';
import { runHook, type HookSession } from '#infrastructure/desktop/hooks';
import { startTimer, timer } from './timer.svelte';
import { showToast } from './toasts.svelte';
import { t } from './i18n';

const MINUTE_MS = 60_000;
export const SESSION_MINUTES = [25, 50, 90] as const;

type Phase = { readonly name: 'choosing' } | { readonly name: 'working'; readonly minutes: number; readonly endsAtEpochMs: number } | { readonly name: 'finished'; readonly minutes: number };

/** Deep Work session: one task on the whole window for a while, with nothing else on screen. */
export const deepWork = $state<{ task: { readonly id: string; readonly title: string; readonly reference: string } | null; phase: Phase }>({ task: null, phase: { name: 'choosing' } });

export function chooseDeepWork(task: Task): void {
	deepWork.task = { id: task.id.value, title: task.title.value, reference: task.github?.issue.toString() ?? '' };
	deepWork.phase = { name: 'choosing' };
}

const sessionOf = (minutes: number): HookSession => ({ title: deepWork.task?.title ?? '', reference: deepWork.task?.reference ?? '', minutes });

async function hook(name: Parameters<typeof runHook>[0], session: HookSession): Promise<void> {
	const failure = await runHook(name, session);
	if (failure !== null) showToast({ kind: 'error', message: t('deepWork.hookFailed', { error: failure }), action: null });
}

export async function startDeepWork(minutes: number): Promise<AppError | null> {
	const task = deepWork.task;
	if (task === null) return null;
	if (timer.running?.taskId !== task.id) {
		const failure = await startTimer(task.id);
		if (failure !== null) return failure;
	}
	deepWork.phase = { name: 'working', minutes, endsAtEpochMs: Date.now() + minutes * MINUTE_MS };
	await hook('deepWorkStart', sessionOf(minutes));
	return null;
}

/** The time is up. The timer keeps running: only the user knows whether they go on. */
export async function finishDeepWork(): Promise<void> {
	if (deepWork.phase.name !== 'working') return;
	const { minutes } = deepWork.phase;
	deepWork.phase = { name: 'finished', minutes };
	const session = sessionOf(minutes);
	await notifyDesktop(t('deepWork.notification', { minutes }), session.title, 'open');
	await hook('deepWorkEnd', session);
}

/** Closes the screen; an unfinished session ends here, and its hook runs too. */
export async function leaveDeepWork(): Promise<void> {
	const { phase } = deepWork;
	const session = phase.name === 'working' ? sessionOf(phase.minutes) : null;
	deepWork.task = null;
	deepWork.phase = { name: 'choosing' };
	if (session !== null) await hook('deepWorkEnd', session);
}
