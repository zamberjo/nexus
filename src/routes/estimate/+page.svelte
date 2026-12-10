<script lang="ts">
	import { Gauge, PartyPopper } from '@lucide/svelte';
	import type { Task } from '#core/domain/task/task';
	import { nexus } from '../../ui/nexus';
	import { errorMessage } from '../../ui/error-message';
	import { dataVersion } from '../../ui/data-version.svelte';
	import { formatMinutes } from '../../ui/format';
	import { preferences } from '../../ui/preferences.svelte';
	import { actionFor } from '../../ui/shortcuts';
	import { openTask, taskHref } from '../../ui/drawer';
	import { setEstimate } from '../../ui/task-actions';
	import { unestimatedTasks } from '../../ui/unestimated';
	import EstimatePicker from '../../ui/components/EstimatePicker.svelte';
	import Kbd from '../../ui/components/Kbd.svelte';

	/**
	 * Estimar de un tirón todo lo que te toca y no tiene estimación: una fila
	 * por tarea con las estimaciones de un clic. Con el teclado, j/k para
	 * moverse y 1–9 para elegir la píldora.
	 */
	let tasks = $state<readonly Task[] | null>(null);
	let selected = $state(0);
	let error = $state<string | null>(null);

	$effect(() => {
		void dataVersion.value;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const [inbox, connection] = await Promise.all([app.value.tasks.inbox.execute(), app.value.github.connection.execute()]);
			if (inbox.isErr()) {
				error = errorMessage(inbox.error);
				return;
			}
			const viewer = connection.isOk() && connection.value.status === 'connected' ? connection.value.account.login : null;
			tasks = unestimatedTasks(inbox.value.tasks, viewer);
			selected = Math.min(selected, Math.max(0, tasks.length - 1));
		})();
	});

	async function estimate(task: Task, minutes: number | null) {
		const failure = await setEstimate(task.id.value, minutes === null ? '' : String(minutes));
		error = failure === null ? null : errorMessage(failure);
	}

	const presets = $derived(preferences.value.estimatePresetsMinutes);
	const current = () => (tasks === null ? undefined : tasks[selected]);

	const SHORTCUTS: Record<string, () => void> = {
		j: () => (selected = Math.min(selected + 1, (tasks?.length ?? 1) - 1)),
		arrowdown: () => (selected = Math.min(selected + 1, (tasks?.length ?? 1) - 1)),
		k: () => (selected = Math.max(selected - 1, 0)),
		arrowup: () => (selected = Math.max(selected - 1, 0)),
		enter: () => {
			const task = current();
			if (task !== undefined) void openTask(task.id.value);
		},
		e: () => document.querySelector<HTMLButtonElement>(`[data-testid="unestimated-row"][data-selected="true"] [data-testid="unestimated-other"]`)?.click()
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		const digit = /^[1-9]$/.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey ? Number(event.key) : null;
		if (digit !== null && !(event.target instanceof HTMLInputElement)) {
			const task = current();
			const minutes = presets[digit - 1];
			if (task !== undefined && minutes !== undefined) {
				event.preventDefault();
				void estimate(task, minutes);
			}
			return;
		}
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<main class="mx-auto w-full max-w-[900px] px-8 pt-6 pb-12">
	<h1 class="flex items-center gap-2 text-xl font-semibold tracking-[-0.015em]"><Gauge size={19} strokeWidth={1.75} aria-hidden="true" />Sin estimar</h1>
	<p class="mt-1 text-[12.5px] text-text-3">
		Tus tareas abiertas sin estimación. Sin ella no cuentan en la capacidad del día. Elige con un clic o con el teclado:
		<Kbd keys={['J']} /> <Kbd keys={['K']} /> para moverte y <Kbd keys={['1']} />–<Kbd keys={[String(Math.min(9, presets.length))]} /> para la estimación.
	</p>
	{#if error !== null}<p class="mt-3 text-[12px] text-err" role="alert" data-testid="unestimated-error">{error}</p>{/if}

	{#if tasks === null}
		<div class="mt-5 space-y-2">
			{#each [0, 1, 2] as i (i)}<div class="nx-skeleton h-11 rounded-lg"></div>{/each}
		</div>
	{:else if tasks.length === 0}
		<div class="mt-10 flex flex-col items-center gap-2 text-center" data-testid="unestimated-empty">
			<PartyPopper size={28} strokeWidth={1.5} class="text-ok" aria-hidden="true" />
			<p class="text-[13px] text-text-2">Todo lo tuyo está estimado.</p>
		</div>
	{:else}
		<p class="mt-4 text-xs text-text-3"><span class="num font-medium text-warn" data-testid="unestimated-count">{tasks.length}</span> por estimar</p>
		<ul class="mt-2 overflow-hidden rounded-lg border border-border bg-surface">
			{#each tasks as task, i (task.id.value)}
				<li
					class="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0 {i === selected ? 'bg-active' : ''}"
					data-testid="unestimated-row"
					data-task-id={task.id.value}
					data-selected={i === selected}
				>
					<div class="min-w-0 flex-1">
						<a href={taskHref(task.id.value)} class="block truncate text-[13px] font-medium hover:underline" data-tip="{task.title.value} · abrir el detalle" data-testid="unestimated-title"
							>{task.title.value}</a
						>
						<span class="num text-[11.5px] text-text-3">{task.github?.issue.toString() ?? 'local'}{task.kanbanColumn !== null ? ` · ${task.kanbanColumn.name}` : ''}</span>
					</div>
					<div class="flex flex-none flex-wrap justify-end gap-1">
						{#each presets as minutes, p (minutes)}
							<button
								type="button"
								class="num inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[12px] text-text-2 hover:border-accent hover:bg-accent-bg hover:text-accent"
								data-tip="Estimar en {formatMinutes(minutes)}{p < 9 ? ` (${p + 1})` : ''}"
								onclick={() => estimate(task, minutes)}
								data-testid="unestimated-preset"
								data-minutes={minutes}
								>{formatMinutes(minutes)}{#if i === selected && p < 9}<span class="text-[10px] text-text-3">{p + 1}</span>{/if}</button
							>
						{/each}
					</div>
					<span data-testid="unestimated-other-wrap"><EstimatePicker value={null} testId="unestimated-other" compact onpick={(m) => estimate(task, m)} /></span>
				</li>
			{/each}
		</ul>
	{/if}
</main>
