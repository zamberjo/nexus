<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ChevronLeft, ChevronRight, Info, KanbanSquare, MessageSquare } from '@lucide/svelte';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import type { KanbanBoard } from '#core/application/tasks/kanban-board';
	import { nexus } from '../../ui/nexus';
	import { errorMessage } from '../../ui/error-message';
	import { dataVersion } from '../../ui/data-version.svelte';
	import { timer } from '../../ui/timer.svelte';
	import { formatMinutes } from '../../ui/format';
	import { columnTone } from '../../ui/tones';
	import { dragSource, dropZone } from '../../ui/pointer-drag';
	import { preferences, updatePreferences } from '../../ui/preferences.svelte';
	import { moveTask, openOnGitHub } from '../../ui/task-actions';
	import { showToast } from '../../ui/toasts.svelte';
	import { Instant } from '#core/shared/time';
	import { openTask, taskHref } from '../../ui/drawer';
	import PrBadge from '../../ui/components/PrBadge.svelte';
	import ChecksBadge from '../../ui/components/ChecksBadge.svelte';
	import LabelChip from '../../ui/components/LabelChip.svelte';
	import BranchTag from '../../ui/components/BranchTag.svelte';
	import Avatar from '../../ui/components/Avatar.svelte';

	// Tablero de un Project: columnas de su campo Status. ←/→ sobre una tarjeta la mueve.
	const configId = $derived(page.url.searchParams.get('project'));
	let board = $state<KanbanBoard | null>(null);
	let loaded = $state(false);
	let error = $state<string | null>(null);
	/** Tarjeta a la que devolver el foco tras moverla con el teclado, y su columna de destino. */
	let focusAfterMove = $state<{ taskId: string; optionId: string } | null>(null);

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
			const card = document.querySelector<HTMLElement>(
				`[data-testid="kanban-column"][data-option-id="${optionId}"] [data-testid="kanban-card"][data-task-id="${taskId}"]`
			);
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

	/** Mueve la tarjeta a la columna vecina (`offset` -1 o +1). */
	function shift(task: Task, offset: number) {
		if (board === null) return;
		const columns = visibleColumns.map((c) => c.column);
		const index = columns.findIndex((c) => c.equals(task.kanbanColumn));
		const target = columns[index === -1 ? (offset > 0 ? 0 : columns.length - 1) : index + offset];
		if (target === undefined) return;
		focusAfterMove = { taskId: task.id.value, optionId: target.optionId };
		const from = task.kanbanColumn;
		void act(() => moveTask(task.id.value, target.optionId, from === null ? null : { fromOptionId: from.optionId, toName: target.name }));
	}

	function onCardKeydown(event: KeyboardEvent, task: Task) {
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			shift(task, event.key === 'ArrowLeft' ? -1 : 1);
		} else if (event.key === 'Enter') {
			// Enter abre el detalle (en Hoy, Enter es el cronómetro).
			event.preventDefault();
			void openTask(task.id.value);
		} else if (event.key === 'o') {
			event.preventDefault();
			void act(() => openOnGitHub(task.id.value));
		}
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
</script>

{#snippet card(task: Task, first: boolean, last: boolean)}
	{@const mainPr = task.linkedPullRequests.find((p) => p.isActive) ?? task.linkedPullRequests[0] ?? null}
	<li
		class="group flex flex-col gap-1.5 rounded-lg border border-border bg-elevated p-2.5 outline-none hover:border-border-strong focus:border-accent {task.isCompleted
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
		<div class="flex items-center gap-1.5">
			<span class="num truncate text-[11px] text-text-3">{task.github?.issue.toString() ?? 'local'}</span>
			{#if task.priority.level === 'urgent' || task.priority.level === 'high'}
				<span class="text-[11px] font-semibold text-err" data-tip="prioridad {task.priority.level}">!</span>
			{/if}
			<div class="flex-1"></div>
			{#if timer.running?.taskId === task.id.value}<span class="size-[7px] rounded-full bg-ok" data-tip="cronometrando"></span>{/if}
			{#each task.details.assignees.slice(0, 2) as login (login)}<Avatar {login} />{/each}
		</div>
		<a href={taskHref(task.id.value)} class="text-[13px] leading-snug font-medium hover:underline" data-tip="{task.title.value} · abrir el detalle" data-testid="kanban-card-title">{task.title.value}</a>
		{#if task.details.labels.length > 0}
			<div class="flex flex-wrap gap-1">
				{#each task.details.labels as label (label.name)}<LabelChip {label} />{/each}
			</div>
		{/if}
		{#if mainPr?.branch}<BranchTag branch={mainPr.branch} />{/if}
		<div class="flex flex-wrap items-center gap-1.5">
			{#each task.linkedPullRequests as pr (pr.nodeId)}
				<PrBadge {pr} taskId={task.id.value} testId="card-pr" />
			{/each}
			{#if mainPr?.checks}<ChecksBadge checks={mainPr.checks} />{/if}
			{#if task.details.commentCount > 0}
				<span class="inline-flex items-center gap-1 text-[11px] text-text-3" data-tip="{task.details.commentCount} comentarios" data-testid="comments"
					><MessageSquare size={12} strokeWidth={1.75} aria-hidden="true" /><span class="num">{task.details.commentCount}</span></span
				>
			{/if}
			<div class="flex-1"></div>
			<span class="num text-[11.5px] {task.estimate === null ? 'text-text-3' : 'text-text-2'}">{task.estimate === null ? 'sin estimar' : formatMinutes(task.estimate.minutes)}</span>
			<span class="flex gap-0.5 opacity-50 group-hover:opacity-100 group-focus:opacity-100">
				<button data-tip="Mover a la columna anterior; GitHub se actualiza al sincronizar (←)" type="button" class="rounded-sm text-text-3 hover:bg-hover hover:text-text disabled:opacity-30" aria-label="Mover a la columna anterior" disabled={first} onclick={() => shift(task, -1)} data-testid="card-left"
					><ChevronLeft size={14} strokeWidth={2} /></button
				>
				<button data-tip="Mover a la columna siguiente; GitHub se actualiza al sincronizar (→)" type="button" class="rounded-sm text-text-3 hover:bg-hover hover:text-text disabled:opacity-30" aria-label="Mover a la columna siguiente" disabled={last} onclick={() => shift(task, 1)} data-testid="card-right"
					><ChevronRight size={14} strokeWidth={2} /></button
				>
			</span>
		</div>
	</li>
{/snippet}

<main class="flex h-full flex-col px-6 pt-5 pb-4">
	<div class="flex items-center gap-3">
		<h1 class="text-[15px] font-semibold">Kanban</h1>
		<div class="inline-flex rounded-md border border-border-strong p-0.5" role="group" aria-label="Vista">
			<span class="inline-flex h-6 items-center rounded-[5px] bg-active px-2.5 text-[12.5px] font-medium">Kanban</span>
			<a href="/inbox?view=list" class="inline-flex h-6 items-center rounded-[5px] px-2.5 text-[12.5px] text-text-2 hover:text-text" data-tip="Bandeja en lista" data-testid="layout-list">Lista</a>
			<a href="/inbox?view=table" class="inline-flex h-6 items-center rounded-[5px] px-2.5 text-[12.5px] text-text-2 hover:text-text" data-tip="Bandeja en tabla" data-testid="layout-table">Tabla</a>
		</div>
		{#if board !== null && board.projects.length > 1}
			<select
				class="h-7 rounded-md border border-border-strong bg-surface px-2 text-[13px] text-text"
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
			<span class="text-[13px] text-text-2" data-testid="kanban-project-name">{board.project.project.ownerLogin} · {board.project.project.title}</span>
		{/if}
		{#if board !== null && excludedCount > 0}
			<button
				type="button"
				class="ml-auto inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] text-text-3 hover:bg-hover hover:text-text"
				data-tip={hiddenCount > 0
					? 'Enseñar las columnas que el filtro de importación excluye: sus tareas no se sincronizan'
					: 'Ocultar las columnas que no se sincronizan (se cambian en Ajustes, en el filtro del Project)'}
				onclick={() => updatePreferences({ showExcludedColumns: hiddenCount > 0 })}
				data-testid="kanban-toggle-excluded"
				>{hiddenCount > 0 ? `Mostrar ${hiddenCount} ${hiddenCount === 1 ? 'columna' : 'columnas'} sin sincronizar` : 'Ocultar las columnas sin sincronizar'}</button
			>
		{/if}
	</div>

	{#if !loaded}
		<div class="mt-5 flex gap-4" data-testid="kanban-loading">
			{#each [0, 1, 2] as i (i)}
				<div class="flex w-[272px] flex-col gap-2">
					<div class="nx-skeleton h-4 w-24"></div>
					<div class="nx-skeleton h-20"></div>
					<div class="nx-skeleton h-20"></div>
				</div>
			{/each}
		</div>
	{:else if board === null && error === null}
		<div class="m-auto flex max-w-sm flex-col items-center gap-2 text-center" data-testid="kanban-empty">
			<KanbanSquare size={28} strokeWidth={1.5} class="text-text-3" aria-hidden="true" />
			<p class="text-[13px] text-text-2">Todavía no sigues ningún Project de GitHub.</p>
			<p class="text-xs text-text-3">Añade uno y sus columnas aparecerán aquí.</p>
			<a href="/settings" class="mt-1 inline-flex h-7 items-center rounded-md bg-accent-solid px-3 text-[13px] font-medium text-on-accent hover:opacity-90" data-tip="Ir a Ajustes (Ctrl ,)">Añadir Project en Ajustes</a>
		</div>
	{/if}

	{#if board !== null}
		<div class="mt-5 flex min-h-0 flex-1 gap-4 overflow-x-auto pb-2">
			{#each visibleColumns as { column, tasks }, columnIndex (column.optionId)}
				<section
					class="flex w-[272px] flex-none flex-col rounded-lg data-[drop-over=true]:bg-accent-bg data-[drop-over=true]:outline data-[drop-over=true]:outline-1 data-[drop-over=true]:outline-accent/40"
					role="group"
					aria-label="Columna {column.name}"
					use:dropZone={{ onDrop: (taskId) => void dropOn(taskId, column) }}
					data-testid="kanban-column"
					data-option-id={column.optionId}
				>
					<h2 class="mb-2 flex h-7 items-center gap-2 px-1 text-[12.5px] font-semibold text-text-2">
						<span class="size-[7px] rounded-full" style="background: {columnTone(column.name)}" aria-hidden="true"></span>
						<span data-testid="kanban-column-name">{column.name}</span>
						<span class="num text-[11.5px] font-normal text-text-3" data-testid="kanban-column-count">{tasks.length}</span>
					</h2>
					{#if isExcluded(column)}
						<p class="mb-2 flex gap-1.5 rounded-md bg-info-bg px-2 py-1.5 text-[11.5px] text-info" data-testid="kanban-excluded">
							<Info size={13} strokeWidth={2} class="mt-px flex-none" aria-hidden="true" />Columna excluida del filtro: la tarea saldrá de Nexus en la próxima sincronización.
						</p>
					{/if}
					<ul class="flex flex-col gap-2" role="listbox" aria-label="tareas de {column.name}">
						{#each tasks as task (task.id.value)}
							{@render card(task, columnIndex === 0, columnIndex === visibleColumns.length - 1)}
						{/each}
					</ul>
				</section>
			{/each}
			{#if board.withoutColumn.length > 0}
				<section class="flex w-[272px] flex-none flex-col" data-testid="kanban-without-column">
					<h2 class="mb-2 flex h-7 items-center gap-2 px-1 text-[12.5px] font-semibold text-text-3">Sin columna <span class="num font-normal">{board.withoutColumn.length}</span></h2>
					<ul class="flex flex-col gap-2" role="listbox" aria-label="tareas sin columna">
						{#each board.withoutColumn as task (task.id.value)}
							{@render card(task, false, false)}
						{/each}
					</ul>
				</section>
			{/if}
		</div>
		<p class="text-[11.5px] text-text-3">Tab para elegir tarjeta · ←/→ moverla de columna · Enter abrir detalle</p>
	{/if}

	{#if error !== null}
		<p class="mt-4 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="kanban-error">{error}</p>
	{/if}
</main>
