<script lang="ts">
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanBoard } from '#core/application/tasks/kanban-board';
	import { nexus } from '../../ui/nexus';
	import { errorMessage } from '../../ui/error-message';
	import { dataVersion } from '../../ui/data-version.svelte';
	import { timer } from '../../ui/timer.svelte';
	import { formatMinutes } from '../../ui/format';
	import { moveTask, toggleTaskTimer } from '../../ui/task-actions';

	// Tablero de un Project: columnas de su campo Status. ←/→ sobre una tarjeta la mueve.
	let configId = $state<string | null>(null);
	let board = $state<KanbanBoard | null>(null);
	let loaded = $state(false);
	let error = $state<string | null>(null);
	/** Tarjeta a la que devolver el foco tras moverla con el teclado. */
	let focusAfterMove = $state<string | null>(null);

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
			const id = focusAfterMove;
			focusAfterMove = null;
			queueMicrotask(() => document.querySelector<HTMLElement>(`[data-testid="kanban-card"][data-task-id="${id}"]`)?.focus());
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
		const columns = board.columns.map((c) => c.column);
		const index = columns.findIndex((c) => c.equals(task.kanbanColumn));
		const target = columns[index === -1 ? (offset > 0 ? 0 : columns.length - 1) : index + offset];
		if (target === undefined) return;
		focusAfterMove = task.id.value;
		void act(() => moveTask(task.id.value, target.optionId));
	}

	function onCardKeydown(event: KeyboardEvent, task: Task) {
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			shift(task, event.key === 'ArrowLeft' ? -1 : 1);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			void act(() => toggleTaskTimer(task.id.value));
		}
	}
</script>

{#snippet card(task: Task, first: boolean, last: boolean)}
	<li
		class="rounded border border-neutral-800 bg-neutral-900 p-2 outline-none focus:border-neutral-500 {task.isCompleted ? 'opacity-50' : ''}"
		tabindex="0"
		role="option"
		aria-selected="false"
		onkeydown={(e) => onCardKeydown(e, task)}
		data-testid="kanban-card"
		data-task-id={task.id.value}
	>
		<a href="/tasks/{task.id.value}" class="block text-neutral-200 hover:underline" data-testid="kanban-card-title">{task.title.value}</a>
		<p class="mt-1 flex items-center gap-2 text-neutral-600">
			<span class="truncate">{task.github?.issue.toString() ?? ''}</span>
			{#if task.estimate !== null}<span>{formatMinutes(task.estimate.minutes)}</span>{/if}
			{#if timer.running?.taskId === task.id.value}<span class="text-emerald-400">●</span>{/if}
			<span class="ml-auto flex gap-2">
				<button type="button" class="hover:text-neutral-200 disabled:opacity-30" disabled={first} onclick={() => shift(task, -1)} data-testid="card-left"
					>‹</button
				>
				<button type="button" class="hover:text-neutral-200 disabled:opacity-30" disabled={last} onclick={() => shift(task, 1)} data-testid="card-right"
					>›</button
				>
			</span>
		</p>
	</li>
{/snippet}

<main class="px-6 py-8 text-xs">
	<div class="flex items-baseline gap-4">
		<h1 class="text-xl font-semibold text-neutral-100">Kanban</h1>
		{#if board !== null && board.projects.length > 1}
			<select
				class="rounded border border-neutral-800 bg-neutral-900 px-2 py-1 text-neutral-300"
				value={board.project.id.value}
				onchange={(e) => (configId = e.currentTarget.value)}
				data-testid="kanban-project"
			>
				{#each board.projects as project (project.id.value)}
					<option value={project.id.value}>{project.project.ownerLogin}#{project.project.number} · {project.project.title}</option>
				{/each}
			</select>
		{:else if board !== null}
			<span class="text-neutral-500" data-testid="kanban-project-name"
				>{board.project.project.ownerLogin}#{board.project.project.number} · {board.project.project.title}</span
			>
		{/if}
	</div>

	{#if loaded && board === null && error === null}
		<p class="mt-6 text-neutral-500" data-testid="kanban-empty">
			Todavía no sigues ningún Project de GitHub. Añade uno en <a href="/settings" class="underline">Ajustes</a>.
		</p>
	{/if}

	{#if board !== null}
		<div class="mt-6 flex gap-4 overflow-x-auto pb-4">
			{#each board.columns as { column, tasks }, columnIndex (column.optionId)}
				<section class="w-64 shrink-0" data-testid="kanban-column" data-option-id={column.optionId}>
					<h2 class="mb-2 flex justify-between text-neutral-400">
						<span data-testid="kanban-column-name">{column.name}</span>
						<span class="text-neutral-600" data-testid="kanban-column-count">{tasks.length}</span>
					</h2>
					<ul class="space-y-2" role="listbox" aria-label="tareas">
						{#each tasks as task (task.id.value)}
							{@render card(task, columnIndex === 0, columnIndex === board.columns.length - 1)}
						{/each}
					</ul>
				</section>
			{/each}
			{#if board.withoutColumn.length > 0}
				<section class="w-64 shrink-0" data-testid="kanban-without-column">
					<h2 class="mb-2 text-neutral-600">Sin columna</h2>
					<ul class="space-y-2" role="listbox" aria-label="tareas">
						{#each board.withoutColumn as task (task.id.value)}
							{@render card(task, false, false)}
						{/each}
					</ul>
				</section>
			{/if}
		</div>
		<p class="text-neutral-700">Tab para elegir tarjeta · ←/→ moverla de columna · Enter cronómetro</p>
	{/if}

	{#if error !== null}
		<p class="mt-4 text-red-400" role="alert" data-testid="kanban-error">{error}</p>
	{/if}
</main>
