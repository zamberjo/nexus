<script lang="ts">
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import { columnTone } from '../tones';
	import { t } from '../i18n';

	// Columna de la tarea: chip con punto de color. Con columnas y `onMove`, el texto del chip es un selector.
	let {
		current,
		columns = [],
		onMove = null
	}: { current: KanbanColumn | null; columns?: readonly KanbanColumn[]; onMove?: ((optionId: string) => void) | null } = $props();
	const editable = $derived(onMove !== null && columns.length > 0);
</script>

<!-- Chip teñido del color de la columna (12 %), texto neutro y sin borde (rediseño 1.1). -->
<span
	class="inline-flex h-5 max-w-[150px] flex-none items-center gap-[5px] rounded-sm pl-[7px] text-[11.5px] leading-none font-medium whitespace-nowrap text-text {editable
		? 'pr-0.5 hover:brightness-95 dark:hover:brightness-125'
		: 'pr-[7px]'}"
	style="background: color-mix(in srgb, {columnTone(current?.name ?? null)} 12%, transparent)"
>
	<span class="size-[7px] flex-none rounded-full" style="background: {columnTone(current?.name ?? null)}" aria-hidden="true"></span>
	{#if editable}
		<select
			class="h-full max-w-[130px] cursor-pointer appearance-none truncate bg-transparent pr-1 outline-none"
			aria-label={t('kanban.chips.moveToColumn')}
			value={current?.optionId ?? ''}
			onchange={(e) => onMove?.(e.currentTarget.value)}
			data-testid="task-column-select"
		>
			{#if current === null}<option value="" disabled>{t('kanban.chips.noColumn')}</option>{/if}
			{#each columns as column (column.optionId)}
				<option value={column.optionId}>{column.name}</option>
			{/each}
		</select>
		<span class="hidden" data-testid="task-column">{current?.name ?? ''}</span>
	{:else}
		<span class="truncate" data-testid="task-column">{current?.name ?? t('common.localTask')}</span>
	{/if}
</span>
