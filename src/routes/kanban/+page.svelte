<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ChevronLeft, ChevronRight, Info, KanbanSquare, Layers, List, MessageSquare, Play, RefreshCw, RotateCcw, Table2, WifiOff } from '@lucide/svelte';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import type { KanbanBoard } from '#core/application/tasks/kanban-board';
	import { nexus } from '../../ui/nexus';
	import { errorMessage } from '../../ui/error-message';
	import { dataVersion } from '../../ui/data-version.svelte';
	import { timer } from '../../ui/timer.svelte';
	import { formatMinutes, formatTime } from '../../ui/format';
	import { columnTone } from '../../ui/tones';
	import { dragSource, dropZone } from '../../ui/pointer-drag';
	import { preferences, updatePreferences } from '../../ui/preferences.svelte';
	import { moveTask, openOnGitHub, planForDay, toggleTaskTimer } from '../../ui/task-actions';
	import { showToast } from '../../ui/toasts.svelte';
	import { syncAllProjects, syncStatus } from '../../ui/sync-status.svelte';
	import { actionFor } from '../../ui/shortcuts';
	import { priorityName } from '../../ui/priority-name';
	import { fieldChips } from '../../ui/project-fields';
	import { Instant } from '#core/shared/time';
	import { openTask, taskHref } from '../../ui/drawer';
	import PrBadge from '../../ui/components/PrBadge.svelte';
	import ChecksBadge from '../../ui/components/ChecksBadge.svelte';
	import LabelChip from '../../ui/components/LabelChip.svelte';
	import Avatar from '../../ui/components/Avatar.svelte';
	import PriorityGlyph from '../../ui/components/PriorityGlyph.svelte';
	import Kbd from '../../ui/components/Kbd.svelte';

	/**
	 * Tablero de un Project (rediseño 1.1): columnas de 232 px con su suma de
	 * estimaciones, tarjetas con prioridad en bandera, Sprint y Domain, y la
	 * columna de completadas plegada en una pestaña. Alt ←/→ mueve la tarjeta
	 * con foco, Ctrl ↵ la cronometra y P la planifica para hoy.
	 */
	const configId = $derived(page.url.searchParams.get('project'));
	let board = $state<KanbanBoard | null>(null);
	let loaded = $state(false);
	let error = $state<string | null>(null);
	/** Tarjeta a la que devolver el foco tras moverla con el teclado, y su columna de destino. */
	let focusAfterMove = $state<{ taskId: string; optionId: string } | null>(null);
	/** Columnas plegadas en pestaña (por defecto, las de completadas) y las que el usuario ha desplegado. */
	let expanded = $state<ReadonlySet<string>>(new Set());
	let folded = $state<ReadonlySet<string>>(new Set());
	let scroller = $state<HTMLElement | null>(null);
	let fitting = $state(0);

	async function load(id: string | null) {
		const app = await nexus();
		if (app.isErr()) {
			error = errorMessage(app.error);
			return;
		}
		const result = await app.value.tasks.kanban.execute(id);
		loaded = true;
		if (result.isErr()) {
			error = errorMessage(result.error);
			return;
		}
		board = result.value;
		if (focusAfterMove !== null) {
			// La tarjeta movida se vuelve a pintar en otra columna: se le devuelve el foco cuando ya está en el DOM.
			await tick();
			const { taskId, optionId } = focusAfterMove;
			const card = document.querySelector<HTMLElement>(`[data-testid="kanban-column"][data-option-id="${optionId}"] [data-testid="kanban-card"][data-task-id="${taskId}"]`);
			if (card !== null) {
				card.focus();
				focusAfterMove = null;
			}
		}
	}

	$effect(() => {
		void dataVersion.value;
		void load(configId);
	});

	async function act(action: () => Promise<AppError | null>) {
		const failure = await action();
		error = failure === null ? null : errorMessage(failure);
	}

	/** Mueve la tarjeta a la columna desplegada vecina (`offset` -1 o +1). */
	function shift(task: Task, offset: number) {
		if (board === null) return;
		const columns = openColumns.map((c) => c.column);
		const index = columns.findIndex((c) => c.equals(task.kanbanColumn));
		const target = columns[index === -1 ? (offset > 0 ? 0 : columns.length - 1) : index + offset];
		if (target === undefined) return;
		focusAfterMove = { taskId: task.id.value, optionId: target.optionId };
		const from = task.kanbanColumn;
		void act(() => moveTask(task.id.value, target.optionId, from === null ? null : { fromOptionId: from.optionId, toName: target.name }));
	}

	async function plan(task: Task) {
		const failure = await planForDay([task.id.value], null);
		showToast(failure === null ? { kind: 'info', message: `«${task.title.value}» en el plan de hoy`, action: null } : { kind: 'error', message: errorMessage(failure), action: null });
	}

	function onCardKeydown(event: KeyboardEvent, task: Task) {
		const action = actionFor<() => void>(
			{
				'alt+arrowleft': () => shift(task, -1),
				'alt+arrowright': () => shift(task, 1),
				enter: () => void openTask(task.id.value),
				'ctrl+enter': () => void act(() => toggleTaskTimer(task.id.value)),
				p: () => void plan(task),
				o: () => void act(() => openOnGitHub(task.id.value))
			},
			event
		);
		if (action === null) return;
		// Enter sobre el enlace del título ya abre el detalle por su cuenta.
		if (event.key === 'Enter' && !event.ctrlKey && event.target instanceof HTMLAnchorElement) return;
		event.preventDefault();
		event.stopPropagation();
		action();
	}

	/**
	 * Soltar una tarjeta en otra columna: se mueve en pantalla en el mismo
	 * frame (optimista) y después se guarda. Si falla, el tablero vuelve a lo
	 * guardado y un aviso ofrece reintentar.
	 */
	async function dropOn(taskId: string, target: KanbanColumn) {
		if (board === null) return;
		const task = [...board.columns.flatMap((c) => c.tasks), ...board.withoutColumn].find((t) => t.id.value === taskId);
		if (task === undefined || task.kanbanColumn?.equals(target)) return;
		const moved = task.moveToColumn(target, Instant.fromEpochMs(Date.now()).unwrapOr(task.updatedAt)).unwrapOr(task);
		board = {
			...board,
			columns: board.columns.map((c) => ({
				column: c.column,
				tasks: c.column.equals(target) ? [...c.tasks, moved] : c.tasks.filter((t) => t.id.value !== taskId)
			})),
			withoutColumn: board.withoutColumn.filter((t) => t.id.value !== taskId)
		};
		const from = task.kanbanColumn;
		const failure = await moveTask(taskId, target.optionId, from === null ? null : { fromOptionId: from.optionId, toName: target.name });
		if (failure !== null) {
			await load(configId);
			showToast({
				kind: 'error',
				message: `No se pudo mover «${task.title.value}» a ${target.name}: ${errorMessage(failure)}`,
				action: { label: 'Reintentar', run: () => dropOn(taskId, target) }
			});
		}
	}

	const isExcluded = (column: KanbanColumn) => board?.project.importFilter.excludedColumnOptionIds.includes(column.optionId) ?? false;
	/** Las columnas excluidas del filtro no se sincronizan: se ocultan salvo que se pida verlas. */
	const visibleColumns = $derived(board === null ? [] : board.columns.filter((c) => preferences.value.showExcludedColumns || !isExcluded(c.column)));
	const hiddenCount = $derived(board === null ? 0 : board.columns.length - visibleColumns.length);
	const excludedCount = $derived(board === null ? 0 : board.columns.filter((c) => isExcluded(c.column)).length);
	/** Plegada: la ha plegado el usuario, o es de completadas y no la ha desplegado. */
	const isFolded = (column: KanbanColumn) =>
		folded.has(column.optionId) || (columnTone(column.name) === 'var(--nx-col-done)' && !expanded.has(column.optionId));
	const openColumns = $derived(visibleColumns.filter((c) => !isFolded(c.column)));

	function setFolded(column: KanbanColumn, fold: boolean) {
		const nextFolded = new Set(folded);
		const nextExpanded = new Set(expanded);
		if (fold) {
			nextFolded.add(column.optionId);
			nextExpanded.delete(column.optionId);
		} else {
			nextFolded.delete(column.optionId);
			nextExpanded.add(column.optionId);
		}
		folded = nextFolded;
		expanded = nextExpanded;
	}

	/** Shift →: despliega la primera columna plegada o, si no hay, se desplaza una columna. */
	function stepColumns(offset: number) {
		if (offset > 0) {
			const firstFolded = visibleColumns.find((c) => isFolded(c.column));
			if (firstFolded !== undefined && (scroller === null || scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 4)) {
				setFolded(firstFolded.column, false);
				return;
			}
		}
		scroller?.scrollBy({ left: offset * 244, behavior: 'smooth' });
	}

	const columnCount = $derived(openColumns.length + (board !== null && board.withoutColumn.length > 0 ? 1 : 0));
	function measure() {
		if (scroller === null) return;
		fitting = Math.min(columnCount, Math.floor((scroller.clientWidth + 12) / 244));
	}
	$effect(() => {
		void columnCount;
		void scroller;
		measure();
	});

	const BOARD_SHORTCUTS: Record<string, () => void> = {
		'shift+arrowright': () => stepColumns(1),
		'shift+arrowleft': () => stepColumns(-1),
		r: () => {
			if (syncStatus.problem !== null) void syncAllProjects();
		}
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		const action = actionFor(BOARD_SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	const sumOf = (tasks: readonly Task[]) => formatMinutes(tasks.reduce((sum, t) => sum + (t.estimate?.minutes ?? 0), 0));
	const segment = (active: boolean) =>
		`inline-flex h-[26px] items-center gap-1.5 rounded-md border px-[9px] text-[12.5px] ${active ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}`;
</script>

<svelte:window onkeydown={onKeydown} onresize={measure} />

{#snippet card(task: Task, first: boolean, last: boolean)}
	{@const mainPr = task.linkedPullRequests.find((p) => p.isActive) ?? task.linkedPullRequests[0] ?? null}
	{@const fields = fieldChips(task)}
	<li
		class="group relative flex flex-col gap-2 rounded-lg border border-border bg-elevated px-2.5 pt-2.5 pb-[9px] outline-none hover:shadow-1 focus:border-[color-mix(in_srgb,var(--nx-accent)_55%,var(--nx-border))] focus:bg-active focus:shadow-[0_0_0_2px_var(--nx-accent-solid)] data-[dragging=true]:rotate-[1.2deg] data-[dragging=true]:shadow-1 {task.isCompleted
			? 'opacity-60'
			: ''}"
		tabindex="0"
		role="option"
		aria-selected="false"
		use:dragSource={{ id: task.id.value }}
		onkeydown={(e) => onCardKeydown(e, task)}
		data-testid="kanban-card"
		data-task-id={task.id.value}
	>
		<div class="flex min-h-5 items-center gap-1.5">
			<span class="num min-w-0 flex-1 truncate text-[11.5px] text-text-3">{task.github?.issue.toString() ?? 'local'}</span>
			<PriorityGlyph level={task.priority.level} name={priorityName(task, board?.projects ?? [])} />
			{#if timer.running?.taskId === task.id.value}<span class="size-[7px] flex-none rounded-full bg-ok" data-tip="Cronometrando" data-testid="kanban-card-running"></span>{/if}
			{#if task.details.assignees.length > 0}
				<span class="flex flex-none items-center">{#each task.details.assignees.slice(0, 2) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}</span>
			{/if}
		</div>
		<a href={taskHref(task.id.value)} class="line-clamp-2 text-[13.5px] leading-[19px] font-medium hover:underline" data-tip="{task.title.value} · abrir el detalle" data-testid="kanban-card-title">{task.title.value}</a>
		{#if task.details.labels.length > 0}
			<div class="flex flex-wrap gap-[5px]">{#each task.details.labels as label (label.name)}<LabelChip {label} />{/each}</div>
		{/if}
		{#if fields.sprint !== null || fields.domain !== null}
			<div class="flex flex-wrap gap-[5px]" data-testid="kanban-card-fields">
				{#if fields.sprint !== null}<span class="inline-flex h-[18px] items-center gap-1 rounded-sm bg-hover px-1.5 text-[11px] font-medium text-text-2" data-tip="Sprint" data-testid="kanban-card-sprint"><RefreshCw size={11} strokeWidth={1.75} aria-hidden="true" />{fields.sprint}</span>{/if}
				{#if fields.domain !== null}<span class="inline-flex h-[18px] items-center gap-1 rounded-sm bg-hover px-1.5 text-[11px] font-medium text-text-2" data-tip="Domain" data-testid="kanban-card-domain"><Layers size={11} strokeWidth={1.75} aria-hidden="true" />{fields.domain}</span>{/if}
			</div>
		{/if}
		<div class="mt-px flex min-h-5 items-center gap-2">
			{#if mainPr !== null}<PrBadge pr={mainPr} taskId={task.id.value} testId="card-pr" />{/if}
			{#if mainPr?.checks}<ChecksBadge checks={mainPr.checks} />{/if}
			{#if task.details.commentCount > 0}
				<span class="inline-flex items-center gap-[3px] text-[11px] text-text-3" data-tip="{task.details.commentCount} comentarios" data-testid="comments"
					><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" /><span class="num">{task.details.commentCount}</span></span
				>
			{/if}
			<div class="flex-1"></div>
			{#if task.estimate === null}
				<span class="inline-flex h-5 items-center rounded-sm border border-dashed border-warn px-[7px] text-[11px] font-medium text-warn">sin estimar</span>
			{:else}
				<span class="num text-[12.5px] font-medium">{formatMinutes(task.estimate.minutes)}</span>
			{/if}
		</div>
		<div class="invisible absolute top-[30px] right-1.5 flex gap-0.5 rounded-md border border-border-strong bg-elevated p-0.5 shadow-1 group-focus-within:visible group-hover:visible" data-testid="kanban-card-actions">
			<button data-tip="Mover a la columna anterior; GitHub se actualiza al sincronizar (Alt ←)" type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label="Mover a la columna anterior" disabled={first} onclick={() => shift(task, -1)} data-testid="card-left"
				><ChevronLeft size={14} strokeWidth={2} /></button
			>
			<button data-tip="Mover a la columna siguiente; GitHub se actualiza al sincronizar (Alt →)" type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label="Mover a la columna siguiente" disabled={last} onclick={() => shift(task, 1)} data-testid="card-right"
				><ChevronRight size={14} strokeWidth={2} /></button
			>
			<button data-tip="Cronometrar esta tarea (Ctrl ↵)" type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label="Cronometrar" onclick={() => act(() => toggleTaskTimer(task.id.value))} data-testid="card-timer"
				><Play size={13} strokeWidth={2} /></button
			>
		</div>
	</li>
{/snippet}

<main class="flex h-full flex-col">
	<div class="flex flex-none flex-wrap items-center gap-3 px-5 pt-3.5 pb-2.5">
		<h1 class="text-lg font-semibold tracking-[-0.015em]">Kanban</h1>
		<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="group" aria-label="Vista">
			<span class={segment(true)}><KanbanSquare size={14} strokeWidth={1.75} aria-hidden="true" />Kanban <span class="num ml-px text-[10px] text-text-3">V K</span></span>
			<a href="/inbox?view=list" class={segment(false)} data-tip="Bandeja en lista (V L)" data-testid="layout-list"><List size={14} strokeWidth={1.75} aria-hidden="true" />Lista <span class="num ml-px text-[10px] text-text-3">V L</span></a>
			<a href="/inbox?view=table" class={segment(false)} data-tip="Bandeja en tabla (V T)" data-testid="layout-table"><Table2 size={14} strokeWidth={1.75} aria-hidden="true" />Tabla <span class="num ml-px text-[10px] text-text-3">V T</span></a>
		</div>
		{#if board !== null && board.projects.length > 1}
			<select
				class="h-7 rounded-md border border-border-strong bg-surface px-2 text-[12.5px] text-text-2"
				aria-label="Project"
				value={board.project.id.value}
				onchange={(e) => goto(`/kanban?project=${e.currentTarget.value}`)}
				data-testid="kanban-project"
			>
				{#each board.projects as project (project.id.value)}
					<option value={project.id.value}>{project.project.ownerLogin} · {project.project.title}</option>
				{/each}
			</select>
		{:else if board !== null}
			<span class="text-[12.5px] text-text-2" data-testid="kanban-project-name">{board.project.project.ownerLogin} · {board.project.project.title}</span>
		{/if}
		<div class="flex-1"></div>
		{#if board !== null}
			<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Columnas" data-testid="kanban-legend">
				<span class="text-xs text-text-3">Columnas</span>
				{#each visibleColumns as { column } (column.optionId)}
					{@const folded = isFolded(column)}
					<button
						type="button"
						class="inline-flex h-6 items-center gap-[5px] rounded-md px-2 text-[11.5px] hover:bg-hover {folded ? 'text-text-3' : 'font-medium text-text'}"
						aria-pressed={!folded}
						data-tip={folded ? `Desplegar la columna ${column.name}` : `Plegar la columna ${column.name} en una pestaña`}
						onclick={() => setFolded(column, !folded)}
						data-testid="kanban-legend-column"
						data-option-id={column.optionId}><span class="size-1.5 rounded-full" style="background: {columnTone(column.name)}" aria-hidden="true"></span>{column.name}</button
					>
				{/each}
			</div>
		{/if}
		{#if board !== null && excludedCount > 0}
			<button
				type="button"
				class="nx-btn nx-btn-ghost nx-btn-sm"
				data-tip={hiddenCount > 0
					? 'Enseñar las columnas que el filtro de importación excluye: sus tareas no se sincronizan'
					: 'Ocultar las columnas que no se sincronizan (se cambian en Ajustes, en el filtro del Project)'}
				onclick={() => updatePreferences({ showExcludedColumns: hiddenCount > 0 })}
				data-testid="kanban-toggle-excluded"
				>{hiddenCount > 0 ? `Mostrar ${hiddenCount} ${hiddenCount === 1 ? 'columna' : 'columnas'} sin sincronizar` : 'Ocultar las columnas sin sincronizar'}</button
			>
		{/if}
	</div>

	{#if syncStatus.problem !== null && board !== null}
		<div class="flex-none px-5 pb-2">
			<div class="flex items-center gap-3 rounded-lg bg-err-bg px-3.5 py-2.5 text-[12.5px]" role="alert" data-testid="kanban-sync-error">
				<WifiOff size={18} strokeWidth={1.75} class="flex-none text-err" aria-hidden="true" />
				<div class="flex min-w-0 flex-1 flex-col">
					<span class="font-semibold">No se pudo sincronizar con GitHub</span>
					<span class="text-text-2"
						>{syncStatus.problem}.{syncStatus.lastRunAt === null ? '' : ` Muestro el tablero de las ${formatTime(syncStatus.lastRunAt)}.`} Lo que muevas se guarda y se sube al reconectar.</span
					>
				</div>
				<button type="button" class="nx-btn nx-btn-secondary" data-tip="Volver a sincronizar con GitHub ahora (R)" onclick={() => syncAllProjects()}
					><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />Reintentar <Kbd keys={['R']} /></button
				>
			</div>
		</div>
	{/if}

	{#if !loaded}
		<div class="flex flex-1 gap-3 px-5 pt-1.5" data-testid="kanban-loading">
			{#each [0, 1, 2, 3] as i (i)}
				<div class="flex w-[232px] flex-none flex-col gap-2">
					<div class="flex h-6 items-center gap-2 px-1"><span class="nx-skeleton size-2 rounded-full"></span><span class="nx-skeleton h-2.5 w-20"></span></div>
					{#each [0, 1] as j (j)}
						<div class="flex flex-col gap-[9px] rounded-lg border border-border bg-elevated px-2.5 py-3">
							<div class="flex justify-between"><span class="nx-skeleton h-2.5 w-20"></span><span class="nx-skeleton size-5 rounded-full"></span></div>
							<span class="nx-skeleton h-[13px] w-[92%]"></span><span class="nx-skeleton h-[13px]" style="width: {j === 0 ? 70 : 55}%"></span>
							<div class="flex gap-1.5"><span class="nx-skeleton h-[18px] w-11"></span><span class="nx-skeleton h-[18px] w-[52px]"></span></div>
						</div>
					{/each}
				</div>
			{/each}
		</div>
	{:else if board === null && error === null}
		<div class="m-auto flex max-w-[360px] flex-col items-center gap-2.5 px-6 py-8 text-center" data-testid="kanban-empty">
			<span class="inline-flex size-11 items-center justify-center rounded-[10px] bg-hover text-text-2"><KanbanSquare size={22} strokeWidth={1.75} aria-hidden="true" /></span>
			<p class="text-sm font-semibold">Todavía no sigues ningún Project de GitHub</p>
			<p class="text-[12.5px] leading-normal text-text-2">Añade uno en Ajustes y sus columnas aparecerán aquí.</p>
			<a href="/settings/projects" class="nx-btn nx-btn-primary mt-1" data-tip="Ir a Ajustes › Projects">Añadir Project en Ajustes</a>
		</div>
	{/if}

	{#if board !== null}
		<div class="flex min-h-0 flex-1 items-start gap-3 overflow-x-auto px-5 pt-1.5 pb-2" bind:this={scroller} onscroll={measure} data-testid="kanban-board">
			{#each visibleColumns as { column, tasks } (column.optionId)}
				{#if isFolded(column)}
					<button
						type="button"
						class="flex h-[210px] w-10 flex-none flex-col items-center gap-2.5 rounded-lg border border-border-strong bg-bg py-2.5 hover:bg-hover"
						aria-label="Mostrar la columna {column.name} ({tasks.length})"
						data-tip="Mostrar la columna {column.name} ({tasks.length}) (Shift →)"
						onclick={() => setFolded(column, false)}
						data-testid="kanban-column-tab"
						data-option-id={column.optionId}
					>
						<span class="size-2 flex-none rounded-full" style="background: {columnTone(column.name)}" aria-hidden="true"></span>
						<span class="text-xs font-semibold text-text-2 [writing-mode:vertical-rl]">{column.name}</span>
						<span class="num text-[11px] text-text-3">{tasks.length}</span>
						<ChevronRight size={14} strokeWidth={1.75} class="text-text-3" aria-hidden="true" />
					</button>
				{:else}
					{@const index = openColumns.findIndex((c) => c.column.optionId === column.optionId)}
					<section
						class="flex w-[232px] flex-none flex-col gap-2 rounded-lg data-[drop-over=true]:bg-accent-bg data-[drop-over=true]:outline data-[drop-over=true]:outline-1 data-[drop-over=true]:outline-accent/40"
						role="group"
						aria-label="Columna {column.name}"
						use:dropZone={{ onDrop: (taskId) => void dropOn(taskId, column) }}
						data-testid="kanban-column"
						data-option-id={column.optionId}
					>
						<h2 class="flex h-6 items-center gap-2 px-1 text-[12.5px] font-semibold">
							<span class="size-2 rounded-full" style="background: {columnTone(column.name)}" aria-hidden="true"></span>
							<span data-testid="kanban-column-name">{column.name}</span>
							<span class="num text-[11.5px] font-normal text-text-3" data-testid="kanban-column-count">{tasks.length}</span>
							<span class="flex-1"></span>
							<span class="num text-[11px] font-normal text-text-3" data-tip="Suma de lo estimado en la columna" data-testid="kanban-column-estimate">{sumOf(tasks)}</span>
						</h2>
						{#if isExcluded(column)}
							<p class="flex gap-1.5 rounded-md bg-info-bg px-2 py-1.5 text-[11.5px] text-info" data-testid="kanban-excluded">
								<Info size={13} strokeWidth={2} class="mt-px flex-none" aria-hidden="true" />Columna excluida del filtro: la tarea saldrá de Nexus en la próxima sincronización.
							</p>
						{/if}
						<ul class="flex flex-col gap-2" role="listbox" aria-label="tareas de {column.name}">
							{#each tasks as task (task.id.value)}
								{@render card(task, index === 0, index === openColumns.length - 1)}
							{:else}
								<li class="rounded-lg border border-dashed border-border-strong px-3 py-[18px] text-center text-xs text-text-3" data-testid="kanban-column-empty">Sin tareas</li>
							{/each}
						</ul>
					</section>
				{/if}
			{/each}
			{#if board.withoutColumn.length > 0}
				<section class="flex w-[232px] flex-none flex-col gap-2" data-testid="kanban-without-column">
					<h2 class="flex h-6 items-center gap-2 px-1 text-[12.5px] font-semibold text-text-3">Sin columna <span class="num font-normal">{board.withoutColumn.length}</span></h2>
					<ul class="flex flex-col gap-2" role="listbox" aria-label="tareas sin columna">
						{#each board.withoutColumn as task (task.id.value)}
							{@render card(task, false, false)}
						{/each}
					</ul>
				</section>
			{/if}
		</div>
		{#if columnCount > fitting && fitting > 0}
			<div class="flex h-[22px] flex-none items-center gap-2.5 px-5" data-testid="kanban-scroll">
				<span class="relative h-1.5 flex-1 rounded-[3px] bg-hover"><span class="absolute inset-y-0 left-0 rounded-[3px] bg-border-strong" style="width: {(fitting / columnCount) * 100}%"></span></span>
				<span class="num text-[11.5px] text-text-3">{fitting} de {columnCount} columnas</span>
				<button type="button" class="nx-icon-btn size-5" aria-label="Columnas anteriores (Shift ←)" data-tip="Columnas anteriores (Shift ←)" onclick={() => stepColumns(-1)}><ChevronLeft size={14} strokeWidth={1.75} /></button>
				<button type="button" class="nx-icon-btn size-5" aria-label="Columnas siguientes (Shift →)" data-tip="Columnas siguientes (Shift →)" onclick={() => stepColumns(1)}><ChevronRight size={14} strokeWidth={1.75} /></button>
			</div>
		{/if}
		<footer class="flex h-8 flex-none items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3" data-testid="kanban-shortcuts">
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['Tab']} /> elegir tarjeta</span>
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['Alt', '←/→']} /> mover de columna</span>
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['↵']} /> detalle</span>
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['P']} /> planificar hoy</span>
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['Ctrl', '↵']} /> cronómetro</span>
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['Shift', '←/→']} /> columnas</span>
		</footer>
	{/if}

	{#if error !== null}
		<p class="mx-5 mt-2 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="kanban-error">{error}</p>
	{/if}
</main>
