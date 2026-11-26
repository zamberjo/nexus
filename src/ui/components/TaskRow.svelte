<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import type { PullRequestState } from '#core/domain/task/linked-pull-request';

	// Fila de una tarea: lo que se ve de ella y lo que se puede hacer sin abrirla.
	let {
		task,
		columns,
		running,
		selected = false,
		testId,
		onMove,
		onEstimate,
		onLog,
		onToggleTimer,
		actions
	}: {
		task: Task;
		/** Columnas de su Project; vacío si es local. */
		columns: readonly KanbanColumn[];
		running: boolean;
		selected?: boolean;
		testId: string;
		onMove: (optionId: string) => void;
		onEstimate: (raw: string) => void;
		onLog: (minutes: number) => Promise<boolean>;
		onToggleTimer: () => void;
		actions?: Snippet;
	} = $props();

	const PR_STATE_LABEL: Record<PullRequestState, string> = {
		draft: 'borrador',
		open: 'abierta',
		in_review: 'en revisión',
		merged: 'fusionada',
		closed: 'cerrada'
	};

	let minutes = $state<number | null>(null);

	async function log() {
		if (await onLog(Number(minutes ?? 0))) minutes = null;
	}
</script>

<li
	class="flex items-center gap-3 rounded px-2 py-1 text-neutral-400 {selected ? 'bg-neutral-900 ring-1 ring-neutral-700' : ''}"
	data-testid={testId}
	data-task-id={task.id.value}
	data-selected={selected}
>
	{@render actions?.()}
	<span class="w-28 shrink-0 truncate text-neutral-600" data-testid="task-issue">{task.github?.issue.toString() ?? 'local'}</span>
	<a href="/tasks/{task.id.value}" class="flex-1 truncate hover:underline {task.isCompleted ? 'text-neutral-600 line-through' : 'text-neutral-200'}" data-testid="task-title"
		>{task.title.value}</a
	>
	{#each task.linkedPullRequests as pr (pr.nodeId)}
		<a
			href={pr.url}
			target="_blank"
			rel="noreferrer"
			class="shrink-0 rounded border border-neutral-800 px-1 {pr.isActive ? 'text-sky-400' : 'text-neutral-600'}"
			data-testid="task-pr">#{pr.ref.number.value} {PR_STATE_LABEL[pr.state]}</a
		>
	{/each}
	{#if columns.length > 0}
		<select
			class="shrink-0 rounded border border-neutral-800 bg-neutral-900 px-1 py-0.5 text-neutral-400"
			value={task.kanbanColumn?.optionId ?? ''}
			onchange={(e) => onMove(e.currentTarget.value)}
			data-testid="task-column-select"
		>
			{#each columns as column (column.optionId)}
				<option value={column.optionId}>{column.name}</option>
			{/each}
		</select>
	{/if}
	<span class="hidden" data-testid="task-column">{task.kanbanColumn?.name ?? ''}</span>
	<!-- Se recrea al cambiar la estimación: WebKit restaura lo tecleado al recargar y taparía el valor sincronizado. -->
	{#key task.estimate?.minutes}
		<input
			type="number"
			min="0"
			placeholder="est."
			title="estimación en minutos"
			autocomplete="off"
			class="w-14 shrink-0 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-neutral-200"
			value={task.estimate?.minutes ?? ''}
			onchange={(e) => onEstimate(e.currentTarget.value)}
			data-testid="task-estimate"
		/>
	{/key}
	<input
		type="number"
		min="1"
		placeholder="min"
		title="minutos a imputar"
		class="w-14 shrink-0 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-neutral-200"
		bind:value={minutes}
		onkeydown={(e) => {
			if (e.key === 'Enter') void log();
		}}
		data-testid="task-log-minutes"
	/>
	<button type="button" class="shrink-0 text-neutral-500 hover:text-neutral-200" onclick={log} data-testid="task-log">imputar</button>
	<button
		type="button"
		class="w-16 shrink-0 text-left hover:text-neutral-100 {running ? 'text-emerald-400' : 'text-neutral-500'}"
		onclick={onToggleTimer}
		data-testid={running ? 'task-timer-stop' : 'task-timer-start'}>{running ? '■ parar' : '▶ iniciar'}</button
	>
</li>
