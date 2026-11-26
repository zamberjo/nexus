<script lang="ts">
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import { columnTone } from '../tones';

	// Columna de la tarea: chip con punto de color. Con columnas y `onMove`, el texto del chip es un selector.
	let {
		current,
		columns = [],
		onMove = null
	}: { current: KanbanColumn | null; columns?: readonly KanbanColumn[]; onMove?: ((optionId: string) => void) | null } = $props();
	const editable = $derived(onMove !== null && columns.length > 0);
</script>

<span
	class="inline-flex h-5 max-w-[150px] flex-none items-center gap-1.5 rounded-sm border border-border pl-1.5 text-[11.5px] whitespace-nowrap text-text-2 {editable
		? 'pr-0.5 hover:border-border-strong'
		: 'pr-1.5'}"
>
	<span class="size-[7px] flex-none rounded-full" style="background: {columnTone(current?.name ?? null)}" aria-hidden="true"></span>
	{#if editable}
		<select
			class="h-full max-w-[130px] cursor-pointer appearance-none truncate bg-transparent pr-1 outline-none"
			aria-label="Mover a columna"
			value={current?.optionId ?? ''}
			onchange={(e) => onMove?.(e.currentTarget.value)}
			data-testid="task-column-select"
		>
			{#if current === null}<option value="" disabled>sin columna</option>{/if}
			{#each columns as column (column.optionId)}
				<option value={column.optionId}>{column.name}</option>
			{/each}
		</select>
		<span class="hidden" data-testid="task-column">{current?.name ?? ''}</span>
	{:else}
		<span class="truncate" data-testid="task-column">{current?.name ?? 'tarea local'}</span>
	{/if}
</span>
