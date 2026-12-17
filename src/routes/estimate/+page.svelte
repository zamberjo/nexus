<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { Check, CheckCheck, RotateCcw, WifiOff } from '@lucide/svelte';
	import type { Task } from '#core/domain/task/task';
	import { nexus } from '../../ui/nexus';
	import { errorMessage } from '../../ui/error-message';
	import { dataVersion } from '../../ui/data-version.svelte';
	import { formatMinutes, formatTime, parseDuration } from '../../ui/format';
	import { preferences } from '../../ui/preferences.svelte';
	import { actionFor, isTyping } from '../../ui/shortcuts';
	import { openTask, taskHref } from '../../ui/drawer';
	import { setEstimate } from '../../ui/task-actions';
	import { unestimatedTasks } from '../../ui/unestimated';
	import { syncAllProjects, syncStatus } from '../../ui/sync-status.svelte';
	import { columnTone } from '../../ui/tones';
	import Kbd from '../../ui/components/Kbd.svelte';

	/**
	 * Estimar de un tirón lo que te toca y no tiene estimación (rediseño 1.1):
	 * una fila por tarea con las estimaciones de un clic y «otra…». Lo que
	 * estimas se queda en la lista con su check mientras sigas aquí, y arriba
	 * se ve el progreso. Con el teclado: J/K para moverse, 1–9 para estimar,
	 * S para omitir y E para escribir otra cantidad.
	 */
	let rows = $state<readonly Task[] | null>(null);
	/** Tareas de esta sesión, en el orden en que aparecieron: las estimadas no se van de la lista. */
	let seen: string[] = [];
	let skipped = $state<ReadonlySet<string>>(new Set());
	let selected = $state(0);
	let error = $state<string | null>(null);
	let custom = $state<Record<string, string>>({});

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
			const pending = unestimatedTasks(inbox.value.tasks, viewer);
			const byId = new Map(inbox.value.tasks.map((t) => [t.id.value, t]));
			for (const t of pending) if (!seen.includes(t.id.value)) seen.push(t.id.value);
			seen = seen.filter((id) => byId.has(id) && !byId.get(id)!.isCompleted);
			rows = seen.map((id) => byId.get(id)!);
			selected = Math.min(selected, Math.max(0, rows.length - 1));
		})();
	});

	const estimated = $derived((rows ?? []).filter((t) => t.estimate !== null));
	const estimatedMinutes = $derived(estimated.reduce((sum, t) => sum + (t.estimate?.minutes ?? 0), 0));
	const presets = $derived(preferences.value.estimatePresetsMinutes);

	/** La siguiente fila sin estimar ni omitir después de `from` (o la misma si no hay). */
	function nextPending(from: number): number {
		const list = rows ?? [];
		for (let i = 1; i <= list.length; i++) {
			const index = (from + i) % list.length;
			const t = list[index]!;
			if (t.estimate === null && !skipped.has(t.id.value)) return index;
		}
		return from;
	}

	async function estimate(index: number, minutes: number | null) {
		const task = rows?.[index];
		if (task === undefined) return;
		const failure = await setEstimate(task.id.value, minutes === null ? '' : String(minutes));
		error = failure === null ? null : errorMessage(failure);
		if (failure === null) {
			custom = { ...custom, [task.id.value]: '' };
			if (index === selected) selected = nextPending(index);
		}
	}

	function skip(index: number) {
		const task = rows?.[index];
		if (task === undefined) return;
		const next = new Set(skipped);
		if (next.has(task.id.value)) next.delete(task.id.value);
		else next.add(task.id.value);
		skipped = next;
		if (index === selected && next.has(task.id.value)) selected = nextPending(index);
	}

	function submitCustom(event: SubmitEvent, index: number, task: Task) {
		event.preventDefault();
		const minutes = parseDuration(custom[task.id.value] ?? '');
		if (minutes === null) return;
		(event.currentTarget as HTMLFormElement).querySelector('input')?.blur();
		void estimate(index, minutes);
	}

	const SHORTCUTS: Record<string, () => void> = {
		j: () => (selected = Math.min(selected + 1, (rows?.length ?? 1) - 1)),
		arrowdown: () => (selected = Math.min(selected + 1, (rows?.length ?? 1) - 1)),
		k: () => (selected = Math.max(selected - 1, 0)),
		arrowup: () => (selected = Math.max(selected - 1, 0)),
		s: () => skip(selected),
		enter: () => {
			const task = rows?.[selected];
			if (task !== undefined) void openTask(task.id.value);
		},
		e: () => void tick().then(() => document.querySelector<HTMLInputElement>('[data-testid="unestimated-row"][data-selected="true"] [data-testid="unestimated-custom"]')?.focus()),
		r: () => {
			if (syncStatus.problem !== null) void syncAllProjects();
		}
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		const digit = /^[1-9]$/.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey ? Number(event.key) : null;
		if (digit !== null && !isTyping(event.target)) {
			const minutes = presets[digit - 1];
			if (rows?.[selected] !== undefined && minutes !== undefined) {
				event.preventDefault();
				void estimate(selected, minutes);
			}
			return;
		}
		if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.closest('a, button, input') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<main class="flex h-full flex-col">
	<div class="min-h-0 flex-1 overflow-y-auto px-7 pt-6 pb-6">
		<div class="mx-auto flex w-full max-w-[1000px] flex-col gap-4">
			<div class="flex flex-wrap items-end gap-3">
				<div class="flex flex-col gap-0.5">
					<h1 class="text-xl font-semibold tracking-[-0.015em]">Sin estimar</h1>
					<p class="text-[12.5px] text-text-2">
						Sin estimación no cuentan en la capacidad del día. Elige con un clic o con las teclas <Kbd keys={['J']} /> <Kbd keys={['K']} /> y <Kbd keys={['1', String(Math.min(9, presets.length))]} />.
					</p>
				</div>
				<div class="flex-1"></div>
				{#if rows !== null && rows.length > 0}
					<div class="flex w-[200px] flex-col gap-1" data-testid="unestimated-progress">
						<div class="flex text-[11.5px] text-text-3">
							<span class="flex-1" data-testid="unestimated-progress-text">{estimated.length} de {rows.length} estimadas</span>
							<span class="num" data-testid="unestimated-progress-sum">{formatMinutes(estimatedMinutes)}</span>
						</div>
						<div class="relative h-1.5 rounded-[3px] bg-hover">
							<div class="absolute inset-y-0 left-0 rounded-[3px] bg-ok transition-[width]" style="width: {(estimated.length / rows.length) * 100}%"></div>
						</div>
					</div>
				{/if}
			</div>

			{#if syncStatus.problem !== null}
				<div class="flex items-center gap-3 rounded-lg bg-err-bg px-3.5 py-2.5 text-[12.5px]" role="alert" data-testid="unestimated-sync-error">
					<WifiOff size={18} strokeWidth={1.75} class="flex-none text-err" aria-hidden="true" />
					<div class="flex min-w-0 flex-1 flex-col">
						<span class="font-semibold">No se pudo sincronizar con GitHub</span>
						<span class="text-text-2"
							>{syncStatus.problem}.{syncStatus.lastRunAt === null ? '' : ` Última sincronización a las ${formatTime(syncStatus.lastRunAt)}.`} Las estimaciones quedan guardadas aquí y se envían al campo del Project al reconectar.</span
						>
					</div>
					<button type="button" class="nx-btn nx-btn-secondary" data-tip="Volver a sincronizar con GitHub ahora (R)" onclick={() => syncAllProjects()}
						><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />Reintentar <Kbd keys={['R']} /></button
					>
				</div>
			{/if}
			{#if error !== null}<p class="text-[12px] text-err" role="alert" data-testid="unestimated-error">{error}</p>{/if}

			{#if rows === null}
				<div class="overflow-hidden rounded-lg border border-border bg-elevated" data-testid="unestimated-loading">
					{#each [0, 1, 2, 3] as i (i)}
						<div class="flex min-h-[62px] items-center gap-3.5 border-b border-border px-3.5 last:border-b-0">
							<span class="nx-skeleton size-[18px] rounded-full"></span>
							<div class="flex flex-1 flex-col gap-2"><span class="nx-skeleton h-3" style="width: {[52, 38, 60, 44][i]}%"></span><span class="nx-skeleton h-2.5 w-28"></span></div>
							{#each [0, 1, 2, 3, 4] as j (j)}<span class="nx-skeleton h-[26px] w-11 rounded-full"></span>{/each}
						</div>
					{/each}
				</div>
			{:else if rows.length === 0}
				<div class="mx-auto mt-12 flex max-w-[380px] flex-col items-center gap-2.5 text-center" data-testid="unestimated-empty">
					<span class="inline-flex size-14 items-center justify-center rounded-full bg-ok-bg text-ok"><CheckCheck size={26} strokeWidth={1.75} aria-hidden="true" /></span>
					<p class="text-lg font-semibold">Todo está estimado</p>
					<p class="text-[13px] text-text-2">Tus tareas abiertas ya cuentan en la capacidad del día. Las nuevas aparecerán aquí.</p>
					<button type="button" class="nx-btn nx-btn-secondary mt-1" data-tip="Ir a la vista Hoy (Alt 1)" onclick={() => goto('/')} data-testid="unestimated-go-today">Ir a Hoy <Kbd keys={['Alt', '1']} /></button>
				</div>
			{:else}
				<span class="hidden" data-testid="unestimated-count">{rows.length - estimated.length}</span>
				<ul class="overflow-hidden rounded-lg border border-border bg-elevated">
					{#each rows as task, i (task.id.value)}
						{@const done = task.estimate !== null}
						{@const isSkipped = skipped.has(task.id.value) && !done}
						{@const isSelected = i === selected}
						<li
							class="flex min-h-[62px] flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-border px-3.5 py-2 last:border-b-0 {isSelected ? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]' : ''} {isSkipped ? 'opacity-60' : ''}"
							data-testid="unestimated-row"
							data-task-id={task.id.value}
							data-selected={isSelected}
							data-estimated={done}
							data-skipped={isSkipped}
							onclick={() => (selected = i)}
							role="presentation"
						>
							{#if done}
								<span class="inline-flex size-[18px] flex-none items-center justify-center rounded-full bg-ok text-on-ok" data-tip="Estimada" data-testid="unestimated-check"><Check size={12} strokeWidth={3} /></span>
							{:else}
								<span class="size-[18px] flex-none rounded-full border-[1.5px] border-dashed border-border-strong" aria-hidden="true"></span>
							{/if}
							<div class="flex min-w-[180px] flex-1 flex-col gap-1">
								<a href={taskHref(task.id.value)} class="truncate text-sm font-medium hover:underline {isSkipped ? 'text-text-3' : ''}" data-tip="{task.title.value} · abrir el detalle" data-testid="unestimated-title">{task.title.value}</a>
								<div class="flex items-center gap-2">
									<span class="num text-[11.5px] text-text-3">{task.github?.issue.toString() ?? 'local'}</span>
									<span
										class="inline-flex h-5 items-center gap-[5px] rounded-sm px-[7px] text-[11.5px] font-medium"
										style="background: color-mix(in srgb, {columnTone(task.kanbanColumn?.name ?? '')} 12%, transparent)"
										><span class="size-[7px] rounded-full" style="background: {columnTone(task.kanbanColumn?.name ?? '')}"></span>{task.kanbanColumn?.name ?? 'tarea local'}</span
									>
								</div>
							</div>
							<div class="flex flex-none flex-wrap items-center justify-end gap-1.5">
								{#each presets as minutes, p (minutes)}
									{@const chosen = task.estimate?.minutes === minutes}
									<button
										type="button"
										class="num inline-flex h-[26px] items-center gap-[5px] rounded-full border px-2.5 text-xs font-medium {chosen
											? 'border-accent-solid bg-accent-solid font-semibold text-on-accent'
											: 'border-border-strong bg-surface text-text-2 hover:bg-hover hover:text-text'}"
										data-tip="Estimar en {formatMinutes(minutes)}{p < 9 ? ` (${p + 1})` : ''}"
										aria-pressed={chosen}
										onclick={() => estimate(i, minutes)}
										data-testid="unestimated-preset"
										data-minutes={minutes}
										>{formatMinutes(minutes)}{#if isSelected && !done && p < 9}<span class="text-[10px] opacity-70">{p + 1}</span>{/if}</button
									>
								{/each}
								<form class="flex" onsubmit={(e) => submitCustom(e, i, task)}>
									<input
										class="num h-[26px] w-16 rounded-md border border-control bg-surface px-2 text-xs text-text outline-none placeholder:text-text-3 focus:border-accent-solid aria-invalid:border-err"
										placeholder="otra…"
										aria-label="Otra estimación (1h30, 45m)"
										aria-invalid={(custom[task.id.value] ?? '').trim() !== '' && parseDuration(custom[task.id.value] ?? '') === null}
										value={custom[task.id.value] ?? (done && !presets.includes(task.estimate!.minutes) ? formatMinutes(task.estimate!.minutes) : '')}
										oninput={(e) => (custom = { ...custom, [task.id.value]: e.currentTarget.value })}
										onfocus={() => (selected = i)}
										onkeydown={(e) => {
											if (e.key === 'Escape') e.currentTarget.blur();
										}}
										data-testid="unestimated-custom"
									/>
								</form>
							</div>
							<div class="flex w-[76px] flex-none justify-end">
								{#if !done}
									<button
										type="button"
										class="nx-btn nx-btn-ghost nx-btn-sm"
										aria-pressed={isSkipped}
										data-tip={isSkipped ? 'Volver a proponerla (S)' : 'Dejarla para luego y pasar a la siguiente (S)'}
										onclick={() => skip(i)}
										data-testid="unestimated-skip">{isSkipped ? 'Omitida' : 'Omitir'}{#if isSelected}<Kbd keys={['S']} />{/if}</button
									>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
				{#if estimated.length === rows.length}
					<p class="flex items-center gap-2 text-[12.5px] text-ok" data-testid="unestimated-done"><CheckCheck size={16} strokeWidth={1.75} aria-hidden="true" />Todo estimado: ya cuentan en la capacidad del día.</p>
				{/if}
			{/if}
		</div>
	</div>
	<footer class="flex h-8 flex-none items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3" data-testid="unestimated-shortcuts">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['J', 'K']} /> moverse</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['1', String(Math.min(9, presets.length))]} /> estimar</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['E']} /> otra cantidad</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['S']} /> omitir</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Alt', '1']} /> ir a Hoy</span>
	</footer>
</main>
