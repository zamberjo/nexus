<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Pause, Play, Plus } from '@lucide/svelte';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import { formatMinutes } from '../format';
	import { taskHref } from '../drawer';
	import ColumnChip from './ColumnChip.svelte';
	import PrBadge from './PrBadge.svelte';
	import ChecksBadge from './ChecksBadge.svelte';

	// Fila de una tarea: lo que se ve de ella y lo que se puede hacer sin abrirla.
	let {
		task,
		columns,
		running,
		selected = false,
		testId,
		tracked = null,
		compact = false,
		onMove,
		onEstimate,
		onLog,
		onToggleTimer,
		leading,
		trailing,
		onDropRow = null
	}: {
		task: Task;
		/** Columnas de su Project; vacío si es local. */
		columns: readonly KanbanColumn[];
		running: boolean;
		selected?: boolean;
		testId: string;
		/** Minutos imputados ese día y en total; `null` no muestra la columna. */
		tracked?: { readonly day: number; readonly total: number } | null;
		/** Fila más baja (Pendientes). */
		compact?: boolean;
		onMove: (optionId: string) => void;
		onEstimate: (raw: string) => void;
		onLog: (minutes: number) => Promise<boolean>;
		onToggleTimer: () => void;
		/** Controles antes del título (casilla, reordenar). */
		leading?: Snippet;
		/** Acciones al final de la fila (planificar, quitar). */
		trailing?: Snippet;
		/** Arrastrar para reordenar: lo que hacer al soltar otra fila encima de esta. */
		onDropRow?: ((draggedTaskId: string) => void) | null;
	} = $props();
	let dropOver = $state(false);

	let minutes = $state<number | null>(null);
	/** PR que da rama y checks: la primera activa, o la primera. */
	const mainPr = $derived(task.linkedPullRequests.find((p) => p.isActive) ?? task.linkedPullRequests[0] ?? null);

	async function log() {
		if (await onLog(Number(minutes ?? 0))) minutes = null;
	}
</script>

<li
	class="group flex items-center gap-2.5 border-b border-border pr-3 last:border-b-0 {dropOver ? 'shadow-[inset_0_2px_0_var(--nx-accent)]' : ''} {compact ? 'h-[38px] pl-3' : 'h-11 pl-2'} {selected
		? 'bg-active'
		: 'hover:bg-hover/60'} {task.isCompleted ? 'opacity-60' : ''}"
	data-testid={testId}
	data-task-id={task.id.value}
	data-selected={selected}
	data-drop-over={dropOver}
	draggable={onDropRow !== null}
	ondragstart={(e) => {
		if (onDropRow === null) return;
		e.dataTransfer?.setData('text/plain', task.id.value);
	}}
	ondragover={(e) => {
		if (onDropRow === null) return;
		e.preventDefault();
		dropOver = true;
	}}
	ondragleave={() => (dropOver = false)}
	ondrop={(e) => {
		if (onDropRow === null) return;
		e.preventDefault();
		dropOver = false;
		const dragged = e.dataTransfer?.getData('text/plain');
		if (dragged && dragged !== task.id.value) onDropRow(dragged);
	}}
>
	{@render leading?.()}
	<div class="flex min-w-0 flex-1 items-center gap-2">
		<a
			href={taskHref(task.id.value)}
			class="truncate hover:underline {compact ? 'text-[13px]' : 'text-[13.5px] font-medium'} {task.isCompleted ? 'line-through' : ''}"
			data-testid="task-title">{task.title.value}</a
		>
		<span class="num flex-none text-[11.5px] text-text-3" data-testid="task-issue">{task.github?.issue.toString() ?? 'local'}</span>
	</div>
	<ColumnChip current={task.kanbanColumn} {columns} onMove={columns.length > 0 ? onMove : null} />
	<div class="flex w-[84px] flex-none gap-1">
		{#each task.linkedPullRequests as pr (pr.nodeId)}
			<PrBadge {pr} />
		{/each}
	</div>
	<div class="flex w-[44px] flex-none">
		{#if mainPr?.checks}<ChecksBadge checks={mainPr.checks} showCount={false} />{/if}
	</div>
	<div class="flex w-[78px] flex-none justify-end">
		<!-- Se recrea al cambiar la estimación: WebKit restaura lo tecleado al recargar y taparía el valor sincronizado. -->
		{#key task.estimate?.minutes}
			<input
				type="number"
				min="0"
				placeholder={task.estimate === null ? 'sin estimar' : ''}
				title="estimación en minutos (e)"
				aria-label="Estimación en minutos"
				autocomplete="off"
				class="num w-[76px] rounded-sm border border-transparent bg-transparent px-1 text-right text-xs text-text-2 placeholder:text-text-3 hover:border-border focus:border-border-strong focus:bg-elevated"
				value={task.estimate?.minutes ?? ''}
				onchange={(e) => onEstimate(e.currentTarget.value)}
				data-testid="task-estimate"
			/>
		{/key}
	</div>
	{#if tracked !== null}
		<div class="num flex w-[122px] flex-none justify-end gap-1.5 text-xs" data-testid="task-tracked" title="imputado ese día / en total">
			{#if tracked.total === 0}
				<span class="text-text-3">—</span>
			{:else}
				<span class="text-text">{formatMinutes(tracked.day)}</span><span class="text-text-3">/ {formatMinutes(tracked.total)}</span>
			{/if}
		</div>
	{:else if !compact}
		<div class="w-[122px] flex-none"></div>
	{/if}
	<span class="flex flex-none items-center gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
		<input
			type="number"
			min="1"
			placeholder="+min"
			aria-label="Minutos a imputar"
			class="num w-12 rounded-sm border border-border bg-transparent px-1 text-right text-[11.5px] placeholder:text-text-3 focus:border-border-strong"
			bind:value={minutes}
			onkeydown={(e) => {
				if (e.key === 'Enter') void log();
			}}
			data-testid="task-log-minutes"
		/>
		<button
			type="button"
			class="inline-flex size-6 items-center justify-center rounded-md text-text-2 hover:bg-hover"
			aria-label="Imputar minutos"
			title="imputar"
			onclick={log}
			data-testid="task-log"><Plus size={13} strokeWidth={2} /></button
		>
	</span>
	{@render trailing?.()}
	<button
		type="button"
		class="inline-flex size-7 flex-none items-center justify-center rounded-full border {running
			? 'border-transparent bg-ok-bg text-ok'
			: 'border-border-strong text-text-2 hover:bg-hover'}"
		aria-label={running ? 'Pausar cronómetro' : 'Iniciar cronómetro'}
		onclick={onToggleTimer}
		data-testid={running ? 'task-timer-stop' : 'task-timer-start'}
	>
		{#if running}<Pause size={12} strokeWidth={2} />{:else}<Play size={12} strokeWidth={2} />{/if}
	</button>
</li>
