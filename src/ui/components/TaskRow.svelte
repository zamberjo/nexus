<script lang="ts">
	import EstimatePicker from './EstimatePicker.svelte';
	import type { Snippet } from 'svelte';
	import { MessageSquare, Pause, Play, Plus } from '@lucide/svelte';
	import type { Density } from '#core/application/ports/user-preferences';
	import { PRIORITY_LABEL } from '../inbox-query';
	import Avatar from './Avatar.svelte';
	import LabelChip from './LabelChip.svelte';
	import PrBadge from './PrBadge.svelte';
	import PriorityGlyph from './PriorityGlyph.svelte';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import { formatMinutes } from '../format';
	import { taskHref } from '../drawer';
	import ColumnChip from './ColumnChip.svelte';
	import PrStack from './PrStack.svelte';
	import { dragSource, dropZone } from '../pointer-drag';
	import ChecksBadge from './ChecksBadge.svelte';

	// Fila de una tarea: lo que se ve de ella y lo que se puede hacer sin abrirla.
	let {
		task,
		columns,
		running,
		selected = false,
		testId,
		tracked = null,
		variant = 'plan',
		density = 'compact',
		dayLabel = 'hoy',
		priorityName = null,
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
		/** `pending`: fila de Pendientes (más baja, sin tiempo). */
		variant?: 'plan' | 'pending';
		/** Compacta: una línea. Cómoda: dos, con repo, etiquetas, asignados, PR y checks. */
		density?: Density;
		/** Cómo se llama el día en el rótulo del tiempo («hoy» o «ese día»). */
		dayLabel?: string;
		/** Nombre de la prioridad (el de GitHub si lo hay). */
		priorityName?: string | null;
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

	let minutes = $state<number | null>(null);
	/** PR que da rama y checks: la primera activa, o la primera. */
	const mainPr = $derived(task.linkedPullRequests.find((p) => p.isActive) ?? task.linkedPullRequests[0] ?? null);

	const compact = $derived(variant === 'pending');
	const comfortable = $derived(density === 'comfortable');
	const height = $derived(comfortable ? (compact ? 'h-[60px] pl-4 gap-3.5 pr-4' : 'h-16 pl-2 gap-3.5 pr-4') : compact ? 'h-[38px] pl-3 gap-2.5 pr-3' : 'h-11 pl-2 gap-2.5 pr-3');

	async function log() {
		if (await onLog(Number(minutes ?? 0))) minutes = null;
	}
</script>

<li
	class="group flex items-center border-b border-border transition-[height] duration-150 ease-(--nx-ease) last:border-b-0 data-[drop-over=true]:shadow-[inset_0_2px_0_var(--nx-accent)] {height} {selected
		? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]'
		: 'hover:bg-hover'} {task.isCompleted ? 'opacity-[.62]' : ''}"
	data-testid={testId}
	data-density={density}
	data-task-id={task.id.value}
	data-selected={selected}
	use:dragSource={{ id: task.id.value, enabled: onDropRow !== null }}
	use:dropZone={{ onDrop: (dragged) => onDropRow?.(dragged), accepts: (dragged) => onDropRow !== null && dragged !== task.id.value }}
>
	{@render leading?.()}
{#if comfortable}
	<div class="flex min-w-0 flex-1 flex-col gap-[5px]">
		<div class="flex min-w-0 items-center gap-2">
			{#if running}<span class="size-[7px] flex-none rounded-full bg-ok" data-testid="task-running-dot"></span>{/if}
			<a
				href={taskHref(task.id.value)}
				class="truncate text-[15px] leading-[22px] font-medium tracking-[-0.005em] hover:underline {task.isCompleted ? 'text-text-3 line-through decoration-[color-mix(in_srgb,var(--nx-text-3)_55%,transparent)]' : ''}"
				data-tip="{task.title.value} · abrir el detalle"
				data-testid="task-title">{task.title.value}</a
			>
			<PriorityGlyph level={task.priority.level} name={priorityName ?? PRIORITY_LABEL[task.priority.level] ?? task.priority.level} />
		</div>
		<div class="flex min-w-0 items-center gap-2.5 overflow-hidden text-xs whitespace-nowrap text-text-3" data-testid="task-line2">
			<span class="num flex-none" data-testid="task-issue">{task.github?.issue.toString() ?? 'tarea local'}</span>
			{#if task.github !== null}<ColumnChip current={task.kanbanColumn} {columns} onMove={columns.length > 0 ? onMove : null} />{/if}
			{#each task.details.labels.slice(0, 2) as label (label.name)}<LabelChip {label} />{/each}
			{#if task.details.assignees.length > 0}
				<span class="flex flex-none items-center" data-testid="task-assignees">
					{#each task.details.assignees.slice(0, 2) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}
				</span>
			{/if}
			{#if mainPr !== null}<PrBadge pr={mainPr} taskId={task.id.value} showState />{/if}
			{#if mainPr?.checks}<ChecksBadge checks={mainPr.checks} />{/if}
			{#if task.details.commentCount > 0}
				<span class="num inline-flex flex-none items-center gap-[3px] text-[11.5px]" data-tip="{task.details.commentCount} comentarios en GitHub" data-testid="task-comments"
					><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" />{task.details.commentCount}</span
				>
			{/if}
		</div>
	</div>
	<div class="flex w-[92px] flex-none flex-col items-end gap-0.5">
		<EstimatePicker value={task.estimate?.minutes ?? null} testId="task-estimate" compact emphasis onpick={(m) => onEstimate(m === null ? '' : String(m))} />
		<span class="pr-1.5 text-[11px] text-text-3">estimado</span>
	</div>
	{#if tracked !== null}
		<div class="flex w-[112px] flex-none flex-col items-end gap-0.5" data-testid="task-tracked" data-tip="Tiempo imputado {dayLabel} / en total">
			<span class="num text-[14px] font-semibold tracking-[-0.01em] {tracked.total === 0 ? 'text-text-3' : 'text-text'}">{tracked.total === 0 ? '—' : formatMinutes(tracked.day)}</span>
			<span class="num text-[11px] text-text-3" data-testid="task-tracked-label">{tracked.total === 0 ? dayLabel : `${dayLabel} · ${formatMinutes(tracked.total)} total`}</span>
		</div>
	{/if}
{:else}
	<div class="flex min-w-0 flex-1 items-center gap-2">
		<a
			href={taskHref(task.id.value)}
			class="truncate hover:underline {compact ? 'text-[13px]' : 'text-[13.5px] font-medium'} {task.isCompleted ? 'line-through' : ''}"
			data-tip="{task.title.value} · abrir el detalle"
			data-testid="task-title">{task.title.value}</a
		>
		<span class="num flex-none text-[11.5px] text-text-3" data-testid="task-issue">{task.github?.issue.toString() ?? 'local'}</span>
	</div>
	<ColumnChip current={task.kanbanColumn} {columns} onMove={columns.length > 0 ? onMove : null} />
	<PrStack prs={task.linkedPullRequests} taskId={task.id.value} />
	<div class="flex w-[44px] flex-none">
		{#if mainPr?.checks}<ChecksBadge checks={mainPr.checks} showCount={false} />{/if}
	</div>
	<div class="flex w-[78px] flex-none justify-end">
		<EstimatePicker value={task.estimate?.minutes ?? null} testId="task-estimate" compact onpick={(m) => onEstimate(m === null ? '' : String(m))} />
	</div>
	{#if tracked !== null}
		<div class="num flex w-[122px] flex-none justify-end gap-1.5 text-xs" data-testid="task-tracked" data-tip="Tiempo imputado ese día / en total">
			{#if tracked.total === 0}
				<span class="text-text-3">—</span>
			{:else}
				<span class={tracked.day === 0 ? 'text-text-3' : 'text-text'}>{formatMinutes(tracked.day)}</span><span class="text-text-3">/ {formatMinutes(tracked.total)}</span>
			{/if}
		</div>
	{:else if !compact}
		<div class="w-[122px] flex-none"></div>
	{/if}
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
			data-tip="Imputar los minutos escritos, terminando ahora"
			onclick={log}
			data-testid="task-log"><Plus size={13} strokeWidth={2} /></button
		>
	</span>
	{@render trailing?.()}
	<button data-tip={running ? 'Pausar el cronómetro de esta tarea (Ctrl .)' : 'Cronometrar esta tarea; para el que estuviera en marcha (↵)'}
		type="button"
		class="inline-flex {comfortable ? 'size-8' : 'size-7'} flex-none items-center justify-center rounded-full border {running
			? 'border-transparent bg-ok-bg text-ok'
			: 'border-border-strong text-text-2 hover:bg-hover'}"
		aria-label={running ? 'Pausar cronómetro' : 'Iniciar cronómetro'}
		onclick={onToggleTimer}
		data-testid={running ? 'task-timer-stop' : 'task-timer-start'}
	>
		{#if running}<Pause size={comfortable ? 14 : 12} strokeWidth={2} />{:else}<Play size={comfortable ? 13 : 12} strokeWidth={2} />{/if}
	</button>
</li>
