import type { Task } from '#core/domain/task/task';
import { onTrayAction, onTrayQuit, quitApp, trayAvailable, updateTray, type TrayAction } from '#infrastructure/desktop/tray';
import { goto } from '$app/navigation';
import { githubInbox } from './github-inbox.svelte';
import { dataVersion } from './data-version.svelte';
import { openTask } from './drawer';
import { errorMessage } from './error-message';
import { nexus } from './nexus';
import { completeTask } from './task-actions';
import { pauseTimer, resumeTimer, startTimer, timer } from './timer.svelte';
import { showToast } from './toasts.svelte';
import { t } from './i18n';

const reference = (task: Task) => task.github?.issue.toString() ?? t('shell.localReference');

/** What the tray has to show now: the running task, which one to go back to, and today's plan. */
async function pushState(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const view = await app.value.planning.dayView.execute(null);
	const last = await app.value.timer.lastTask.execute();
	const runningId = timer.running?.taskId ?? null;
	const runningTask = runningId === null ? null : (view.isOk() ? view.value.tasks.find((t) => t.id.value === runningId) : undefined) ?? (await app.value.tasks.get.execute(runningId)).unwrapOr(null);
	const urgent = githubInbox.value?.view.urgent ?? 0;
	await updateTray({
		running:
			timer.running === null || runningTask === null
				? null
				: { taskId: runningTask.id.value, reference: reference(runningTask), title: runningTask.title.value, startedAtEpochMs: timer.running.startedAtEpochMs },
		canResume: last.isOk() && last.value !== null,
		plan: view.isOk()
			? view.value.tasks.filter((t) => !t.isCompleted && t.id.value !== runningId).map((t) => ({ taskId: t.id.value, reference: reference(t), title: t.title.value }))
			: [],
		urgent,
		labels: {
			pause: t('shell.tray.pause'),
			// Rust fills in the shortened title, so the placeholder goes through as is.
			complete: t('shell.tray.complete', { title: '{title}' }),
			stopped: t('shell.tray.stopped'),
			resume: t('shell.tray.resume'),
			plan: t('shell.tray.plan'),
			open: t('shell.tray.open'),
			quit: t('shell.tray.quit'),
			inbox: t('shell.tray.inbox', urgent)
		}
	});
}

async function run(action: TrayAction): Promise<void> {
	if (action.kind === 'inbox') return goto(action.taskId === null ? '/github' : `/github?item=${encodeURIComponent(action.taskId)}`);
	if (action.kind === 'detail') return action.taskId === null ? undefined : openTask(action.taskId);
	const running = timer.running;
	const failure =
		action.kind === 'pause'
			? await pauseTimer()
			: action.kind === 'resume'
				? await resumeTimer()
				: action.kind === 'complete'
					? running === null
						? null
						: await completeTask(running.taskId, running.title)
					: action.taskId === null
						? null
						: await startTimer(action.taskId);
	if (failure !== null) showToast({ kind: 'error', message: errorMessage(failure), action: null });
}

/**
 * System tray icon: updated whenever the timer or the data change, and its
 * options use the same actions as the window. «Salir» does what closing the
 * app does (`onQuit`) and exits.
 * Returns whether there is a tray and how to stop listening.
 */
export async function startTray(onQuit: () => Promise<void>): Promise<{ available: boolean; stop: () => void }> {
	const available = await trayAvailable();
	// Clicks on notifications arrive this way too, with or without a tray.
	const unlistenAction = await onTrayAction((action) => void run(action));
	if (!available) return { available, stop: unlistenAction };
	const stopEffect = $effect.root(() => {
		$effect(() => {
			void dataVersion.value;
			void timer.running;
			void githubInbox.value;
			void pushState();
		});
	});
	const unlistenQuit = await onTrayQuit(() => {
		void (async () => {
			await onQuit();
			await quitApp();
		})();
	});
	return {
		available,
		stop: () => {
			stopEffect();
			unlistenAction();
			unlistenQuit();
		}
	};
}
