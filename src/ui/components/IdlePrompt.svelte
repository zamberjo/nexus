<script lang="ts">
	import { rememberFocus } from '../focus-return';
	import { Coffee, Play, Search } from '@lucide/svelte';
	import type { Task } from '#core/domain/task/task';
	import type { IdleResolution } from '#core/application/timetracking/idle';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { notifyDataChanged } from '../data-version.svelte';
	import { formatMinutes, formatTime } from '../format';
	import { idle } from '../idle-watch.svelte';
	import { refreshTimer, timer } from '../timer.svelte';
	import { syncAllProjects } from '../sync-status.svelte';
	import { t } from '../i18n';

	/**
	 * Al volver tras un rato sin actividad: ¿qué hacías? Seguir con lo que
	 * estaba en marcha, un descanso (no cuenta) o imputarlo a una tarea.
	 */
	let query = $state('');
	let tasks = $state<readonly Task[]>([]);
	let error = $state<string | null>(null);
	let busy = $state(false);

	const period = $derived(idle.pending);
	let panel = $state<HTMLElement | null>(null);

	// El foco va al aviso: Esc («seguía con lo mismo») tiene que llegarle.
	$effect(() => {
		if (period === null) return;
		const restoreFocus = rememberFocus(() => panel);
		panel?.focus();
		return restoreFocus;
	});
	const minutes = $derived(period === null ? 0 : Math.round((period.toEpochMs - period.fromEpochMs) / 60_000));

	// Tareas para imputar: las del plan de hoy, o las que encuentra la búsqueda.
	$effect(() => {
		if (period === null) return;
		const text = query.trim();
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			if (text === '') {
				const view = await app.value.planning.dayView.execute(null);
				tasks = view.isOk() ? view.value.tasks.filter((t) => !t.isCompleted).slice(0, 8) : [];
			} else {
				const found = await app.value.tasks.search.execute(`${text} is:open`);
				tasks = found.isOk() ? found.value.slice(0, 8) : [];
			}
		})();
	});

	async function resolve(resolution: IdleResolution) {
		if (period === null || busy) return;
		busy = true;
		const app = await nexus();
		const result = app.isErr() ? app : await app.value.timer.resolveIdle.execute({ ...period, resolution });
		busy = false;
		if (result.isErr()) {
			error = errorMessage(result.error);
			return;
		}
		idle.pending = null;
		query = '';
		error = null;
		await refreshTimer();
		notifyDataChanged();
		void syncAllProjects();
	}
</script>

{#if period !== null}
	<div class="nx-scrim-in fixed inset-0 z-50 grid place-items-center bg-scrim p-6" role="presentation">
		<div
			bind:this={panel}
			class="nx-palette-in w-[480px] max-w-full rounded-xl border border-border bg-surface p-5 shadow-2 outline-none"
			role="dialog"
			aria-modal="true"
			aria-labelledby="idle-title"
			tabindex="-1"
			onkeydown={(e) => {
				if (e.key === 'Escape') {
					e.preventDefault();
					e.stopPropagation();
					void resolve({ kind: 'keep' });
				}
			}}
			data-testid="idle-prompt"
		>
			<h2 id="idle-title" class="text-[15px] font-semibold">{t('shell.idle.titleBefore')} <span class="num" data-testid="idle-minutes">{formatMinutes(minutes)}</span> {t('shell.idle.titleAfter')}</h2>
			<p class="mt-1 text-[12.5px] text-text-3">
				{t('shell.idle.from')} <span class="num" data-testid="idle-from">{formatTime(period.fromEpochMs)}</span> {t('shell.idle.to')} <span class="num" data-testid="idle-to">{formatTime(period.toEpochMs)}</span>{t('shell.idle.question')}
			</p>

			<div class="mt-4 flex flex-col gap-2">
				{#if timer.running !== null}
					<button data-tip={t('shell.idle.keepTip')}
						type="button"
						class="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-left text-[13px] hover:border-border-strong hover:bg-hover"
						onclick={() => resolve({ kind: 'keep' })}
						data-testid="idle-keep"
						><Play size={14} class="text-ok" aria-hidden="true" /><span>{t('shell.idle.keep', { title: timer.running.title })}<span class="block text-[11.5px] text-text-3">{t('shell.idle.keepHint')}</span></span></button
					>
				{/if}
				<button data-tip={t('shell.idle.breakTip')}
					type="button"
					class="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-left text-[13px] hover:border-border-strong hover:bg-hover"
					onclick={() => resolve({ kind: 'break' })}
					data-testid="idle-break"
					><Coffee size={14} class="text-text-3" aria-hidden="true" /><span
						>{t('shell.idle.break')}<span class="block text-[11.5px] text-text-3">{timer.running !== null ? t('shell.idle.breakHintRunning') : t('shell.idle.breakHintStopped')}</span></span
					></button
				>
			</div>

			<div class="mt-4 border-t border-border pt-3">
				<p class="text-xs font-semibold text-text-2">{t('shell.idle.assignTitle')}</p>
				<label class="mt-2 flex h-8 items-center gap-2 rounded-md border border-border px-2.5 text-text-3 focus-within:border-accent">
					<Search size={13} aria-hidden="true" />
					<input class="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none" placeholder={t('shell.idle.searchPlaceholder')} bind:value={query} aria-label={t('shell.idle.searchAria')} data-testid="idle-search" />
				</label>
				<ul class="mt-1.5 max-h-56 overflow-y-auto">
					{#each tasks as task (task.id.value)}
						<li>
							<button data-tip={t('shell.idle.taskTip')}
								type="button"
								class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-text-2 hover:bg-hover hover:text-text"
								onclick={() => resolve({ kind: 'assign', taskId: task.id.value })}
								data-testid="idle-task"
								data-task-id={task.id.value}
								><span class="min-w-0 flex-1 truncate" data-testid="idle-task-title">{task.title.value}</span><span class="num flex-none text-[11px] text-text-3"
									>{task.github?.issue.toString() ?? t('shell.localReference')}</span
								></button
							>
						</li>
					{:else}
						<li class="px-2 py-1.5 text-[12.5px] text-text-3" data-testid="idle-tasks-empty">{query.trim() === '' ? t('shell.idle.emptyPlan') : t('shell.idle.noMatch')}</li>
					{/each}
				</ul>
			</div>
			{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="idle-error">{error}</p>{/if}
		</div>
	</div>
{/if}
