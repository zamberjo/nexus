<script lang="ts">
	import EstimatePicker from './EstimatePicker.svelte';
	import type { Snippet } from 'svelte';
	import { ClockPlus, GripVertical, MessageSquare, Pause, Play } from '@lucide/svelte';
	import type { Density } from '#core/application/ports/user-preferences';
	import { PRIORITY_LABEL } from '../inbox-query';
	import Avatar from './Avatar.svelte';
	import LabelChip from './LabelChip.svelte';
	import DescriptionChanged from './DescriptionChanged.svelte';
	import PrBadge from './PrBadge.svelte';
	import PriorityGlyph from './PriorityGlyph.svelte';
	import Kbd from './Kbd.svelte';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import { formatMinutes, parseDuration } from '../format';
	import { taskHref } from '../drawer';
	import ColumnChip from './ColumnChip.svelte';
	import PrStack from './PrStack.svelte';
	import { dragSource, dropZone } from '../pointer-drag.svelte';
	import ChecksBadge from './ChecksBadge.svelte';
	import { t } from '../i18n';

	/**
	 * Task row (redesign 1.1): eight elements always visible (checkbox, P0/P1
	 * priority, title, id, column, PR, estimate, logged time and timer). The
	 * drag handle and the actions ("Log time", "Remove from plan" or "+ day")
	 * sit in a fixed slot and only show on hover, with the row selected or
	 * focused, so nothing shifts.
	 */
	let {
		task,
		columns,
		running,
		selected = false,
		testId,
		tracked = null,
		variant = 'plan',
		density = 'compact',
		dayLabel = t('today.dayLabel.today'),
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
		/** Columns of its Project; empty if local. */
		columns: readonly KanbanColumn[];
		running: boolean;
		selected?: boolean;
		testId: string;
		/** Minutes logged that day and in total; `null`: no time (Pending). */
		tracked?: { readonly day: number; readonly total: number } | null;
		/** `pending`: a Pending row (its action is "+ day", not logging time). */
		variant?: 'plan' | 'pending';
		/** Compact: one line. Comfortable: two, with repo, labels, assignees, PR and checks. */
		density?: Density;
		/** How the day is named in the time label ("today" or "that day"). */
		dayLabel?: string;
		/** Priority name (GitHub's if there is one). */
		priorityName?: string | null;
		onMove: (optionId: string) => void;
		onEstimate: (raw: string) => void;
		onLog: (minutes: number) => Promise<boolean>;
		onToggleTimer: () => void;
		/** Completion checkbox, before the title. */
		leading?: Snippet;
		/** Row actions (remove from plan, + day), in the slot that appears on hover. */
		trailing?: Snippet;
		/** Drag to reorder: what to do when another row is dropped on this one. */
		onDropRow?: ((draggedTaskId: string) => void) | null;
	} = $props();

	/** PR that provides branch and checks: the first active one, or the first. */
	const mainPr = $derived(task.linkedPullRequests.find((p) => p.isActive) ?? task.linkedPullRequests[0] ?? null);
	const comfortable = $derived(density === 'comfortable');
	const prioName = $derived(priorityName ?? PRIORITY_LABEL[task.priority.level] ?? task.priority.level);

	/** "Log time" menu: +15 min, +30 min, +1 h or a typed amount (45, 1h30). */
	let logMenu = $state(false);
	let other = $state<string | null>(null);
	let menu = $state<HTMLElement | null>(null);
	const PRESETS = [15, 30, 60] as const;

	export function openLog() {
		logMenu = true;
		other = null;
		queueMicrotask(() => menu?.querySelector<HTMLElement>('[data-testid="task-log-option"]')?.focus());
	}

	async function log(minutes: number) {
		if (await onLog(minutes)) {
			logMenu = false;
			other = null;
		}
	}

	function onMenuKeydown(event: KeyboardEvent) {
		if (event.target instanceof HTMLInputElement) {
			if (event.key === 'Escape') {
				event.stopPropagation();
				logMenu = false;
			}
			return;
		}
		const key = event.key.toLowerCase();
		const preset = key === '1' ? 15 : key === '2' ? 30 : key === '3' ? 60 : null;
		if (preset !== null || key === 't' || key === 'escape') {
			event.preventDefault();
			event.stopPropagation();
			if (preset !== null) void log(preset);
			else if (key === 't') other = '';
			else logMenu = false;
		}
	}

	function onWindowPointer(event: PointerEvent) {
		if (logMenu && menu !== null && !menu.contains(event.target as Node) && !(event.target as HTMLElement).closest('[data-testid="task-log"]')) logMenu = false;
	}

	/** What only shows on hover, with the row selected or focused (its slot is always reserved). */
	const reveal = $derived(
		logMenu || selected ? 'visible' : 'invisible group-hover:visible group-focus-within:visible'
	);
</script>

<svelte:window onpointerdown={onWindowPointer} />

<li
	class="group relative flex items-center border-b border-border last:border-b-0 data-[drop-over=true]:shadow-[inset_0_2px_0_var(--nx-accent)] {comfortable
		? 'min-h-[60px] gap-3 py-2 pr-3 pl-1'
		: 'h-9 gap-2.5 pr-2.5 pl-1'} {selected ? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]' : 'hover:bg-hover'} {task.isCompleted ? 'opacity-60' : ''}"
	data-testid={testId}
	data-density={density}
	data-task-id={task.id.value}
	data-selected={selected}
	{@attach dragSource(() => ({ id: task.id.value, enabled: onDropRow !== null }))}
	{@attach dropZone(() => ({ onDrop: (dragged) => onDropRow?.(dragged), accepts: (dragged) => onDropRow !== null && dragged !== task.id.value }))}
>
	<span class="flex w-4 flex-none justify-center text-text-3 {onDropRow !== null ? reveal : 'invisible'}" aria-hidden="true" data-testid="task-grip"><GripVertical size={14} strokeWidth={1.75} /></span>
	{@render leading?.()}
	{#if comfortable}
		<div class="flex min-w-0 flex-1 flex-col gap-[5px]">
			<div class="flex min-w-0 items-center gap-2">
				<PriorityGlyph level={task.priority.level} name={prioName} onlyHigh />
				<a
					href={taskHref(task.id.value)}
					class="truncate text-[15px] leading-[22px] font-medium tracking-[-0.005em] hover:underline {task.isCompleted ? 'text-text-3 line-through' : ''}"
					data-tip={t('today.row.openDetail', { title: task.title.value })}
					data-testid="task-title">{task.title.value}</a
				>
				<DescriptionChanged taskId={task.id.value} />
			</div>
			<div class="flex min-w-0 items-center gap-2 overflow-hidden text-xs whitespace-nowrap text-text-3" data-testid="task-line2">
				<span class="num flex-none text-[11.5px]" data-testid="task-issue">{task.github?.issue.toString() ?? t('today.row.local')}</span>
				<ColumnChip current={task.kanbanColumn} {columns} onMove={columns.length > 0 ? onMove : null} />
				{#each task.details.labels.slice(0, 2) as label (label.name)}<LabelChip {label} />{/each}
				{#if task.details.assignees.length > 0}
					<span class="flex flex-none items-center" data-testid="task-assignees">
						{#each task.details.assignees.slice(0, 2) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}
					</span>
				{/if}
				{#if mainPr !== null}<span class="flex flex-none items-center gap-1.5"><PrBadge pr={mainPr} taskId={task.id.value} showState />{#if mainPr.checks}<ChecksBadge checks={mainPr.checks} />{/if}</span>{/if}
				{#if task.details.commentCount > 0}
					<span class="num inline-flex flex-none items-center gap-[3px] text-[11.5px]" data-tip={t('today.row.comments', { count: task.details.commentCount })} data-testid="task-comments"
						><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" />{task.details.commentCount}</span
					>
				{/if}
			</div>
		</div>
	{:else}
		<div class="flex min-w-0 flex-1 items-center gap-2">
			<PriorityGlyph level={task.priority.level} name={prioName} onlyHigh />
			<a
				href={taskHref(task.id.value)}
				class="truncate text-[13.5px] font-medium hover:underline {task.isCompleted ? 'text-text-3 line-through' : ''}"
				data-tip={t('today.row.openDetail', { title: task.title.value })}
				data-testid="task-title">{task.title.value}</a
			>
			<DescriptionChanged taskId={task.id.value} />
		</div>
		<span class="num w-[112px] flex-none truncate text-[11.5px] text-text-3" data-testid="task-issue">{task.github?.issue.toString() ?? t('today.row.local')}</span>
		<div class="flex w-[100px] flex-none"><ColumnChip current={task.kanbanColumn} {columns} onMove={columns.length > 0 ? onMove : null} /></div>
		<PrStack prs={task.linkedPullRequests} taskId={task.id.value} width={76} />
	{/if}
	<div class="flex flex-none flex-col items-end gap-px {comfortable ? 'w-[84px]' : 'w-[54px]'}">
		<EstimatePicker value={task.estimate?.minutes ?? null} testId="task-estimate" compact emphasis={comfortable} onpick={(m) => onEstimate(m === null ? '' : String(m))} />
		{#if comfortable}<span class="pr-1.5 text-[11px] text-text-3">{task.estimate === null ? t('common.unestimated') : t('today.row.estimated')}</span>{/if}
	</div>
	<div
		class="num flex flex-none flex-col items-end gap-px {comfortable ? 'w-[84px]' : 'w-[50px]'}"
		data-testid={tracked === null ? undefined : 'task-tracked'}
		data-tip={tracked === null ? undefined : t('today.row.trackedTip', dayLabel, tracked.total > 0 ? formatMinutes(tracked.total) : null)}
	>
		{#if tracked !== null}
			<span class="{comfortable ? 'text-[12.5px]' : 'text-xs'} {tracked.day === 0 ? 'text-text-3' : 'text-text-2'}" data-testid="task-tracked-day">{tracked.day === 0 ? '—' : formatMinutes(tracked.day)}</span>
			{#if comfortable}<span class="text-[11px] text-text-3" data-testid="task-tracked-label">{tracked.day === 0 ? t('today.row.untracked') : t('today.row.tracked')}</span>{/if}
		{/if}
	</div>
	<div class="relative flex w-16 flex-none items-center justify-end {reveal}" data-testid="task-actions">
		{#if variant === 'plan'}
			<button
				type="button"
				class="nx-icon-btn"
				aria-label={t('today.row.logMenu.button')}
				aria-haspopup="menu"
				aria-expanded={logMenu}
				data-tip={t('today.row.logMenu.buttonTip')}
				onclick={() => (logMenu ? (logMenu = false) : openLog())}
				data-testid="task-log"><ClockPlus size={15} strokeWidth={1.75} /></button
			>
		{/if}
		{@render trailing?.()}
		{#if logMenu}
			<div
				bind:this={menu}
				class="nx-palette-in absolute top-8 right-0 z-30 w-[190px] rounded-lg border border-border-strong bg-elevated p-1 shadow-1"
				role="menu"
				aria-label={t('today.row.logMenu.label')}
				tabindex="-1"
				onkeydown={onMenuKeydown}
				data-testid="task-log-menu"
			>
				{#each PRESETS as minutes, i (minutes)}
					<button
						type="button"
						role="menuitem"
						class="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[12.5px] text-text-2 hover:bg-active hover:text-text focus:bg-active focus:text-text focus:outline-none"
						data-tip={t('today.row.logMenu.presetTip', { amount: formatMinutes(minutes) })}
						onclick={() => log(minutes)}
						data-testid="task-log-option"
						data-minutes={minutes}><span class="flex-1">{t('today.row.logMenu.preset', minutes)}</span><Kbd keys={[String(i + 1)]} /></button
					>
				{/each}
				{#if other === null}
					<button
						type="button"
						role="menuitem"
						class="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left text-[12.5px] text-text-2 hover:bg-active hover:text-text focus:bg-active focus:text-text focus:outline-none"
						data-tip={t('today.row.logMenu.otherTip')}
						onclick={() => (other = '')}
						data-testid="task-log-other"><span class="flex-1">{t('today.row.logMenu.other')}</span><Kbd keys={['T']} /></button
					>
				{:else}
					<form
						class="flex flex-col gap-1 p-1"
						onsubmit={(e) => {
							e.preventDefault();
							const minutes = parseDuration(other ?? '');
							if (minutes !== null) void log(minutes);
						}}
					>
						<!-- svelte-ignore a11y_autofocus -->
						<input
							bind:value={other}
							autofocus
							placeholder={t('today.row.logMenu.otherPlaceholder')}
							aria-label={t('today.row.logMenu.otherLabel')}
							aria-invalid={other !== '' && parseDuration(other ?? '') === null}
							class="nx-field nx-field-sm num w-full"
							data-testid="task-log-minutes"
						/>
						{#if other !== '' && parseDuration(other ?? '') === null}<span class="text-[11.5px] text-err">{t('today.row.logMenu.otherInvalid')}</span>{/if}
					</form>
				{/if}
			</div>
		{/if}
	</div>
	<button
		data-tip={running ? t('today.row.timerPauseTip') : t('today.row.timerStartTip')}
		type="button"
		class="inline-flex {comfortable ? 'size-8' : 'size-7'} flex-none items-center justify-center rounded-full border {running
			? 'border-transparent bg-ok/18 text-ok'
			: 'border-border-strong text-text-2 hover:bg-hover'}"
		aria-label={running ? t('today.row.timerPause') : t('today.row.timerStart')}
		onclick={onToggleTimer}
		data-testid={running ? 'task-timer-stop' : 'task-timer-start'}
	>
		{#if running}<Pause size={comfortable ? 14 : 12} strokeWidth={2} />{:else}<Play size={comfortable ? 14 : 12} strokeWidth={2} />{/if}
	</button>
</li>
