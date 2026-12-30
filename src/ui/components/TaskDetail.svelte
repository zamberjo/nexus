<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		Boxes,
		Clock,
		GitPullRequest,
		Send,
		CalendarDays,
		CalendarPlus,
		Check,
		ChevronDown,
		Columns3,
		Copy,
		ExternalLink,
		Flag,
		FilePenLine,
		Focus,
		Gauge,
		Hash,
		Pause,
		Play,
		Plus,
		Repeat,
		RotateCcw,
		Tag,
		Timer,
		Users
	} from '@lucide/svelte';
	import { copyText } from '../clipboard';
	import { scrollParent, scrollTarget, type ScrollStep } from '../scroll';
	import Kbd from './Kbd.svelte';
	import SyncErrorBanner from './SyncErrorBanner.svelte';
	import { ValidationError, type AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import type { PriorityOption } from '#core/domain/project/github-project-config';
	import type { TaskTime } from '#core/application/timetracking/time-blocks';
	import { PRIORITY_LEVELS } from '#core/domain/task/task-priority';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { dataVersion } from '../data-version.svelte';
	import { timer } from '../timer.svelte';
	import { age, isJustNow, blockRange, formatClock, formatMinutes, formatTime, parseClock, parseDuration, toClockInput, toLocalDate } from '../format';
	import type { DescriptionEdit } from '#core/application/ports/description-edits';
	import { descriptionChanges, editorName, markDescriptionSeen } from '../description-changes.svelte';
	import { chooseDeepWork } from '../deep-work.svelte';
	import { quickBlock } from '../quick-log';
	import {
		adjustBlock,
		completeTask,
		deleteBlock,
		editTask,
		logBlock,
		logMinutes,
		moveTask,
		openOnGitHub,
		planForDay,
		reopenTask,
		setEstimate,
		toggleTaskTimer
	} from '../task-actions';
	import ColumnChip from './ColumnChip.svelte';
	import PrBadge from './PrBadge.svelte';
	import ChecksBadge from './ChecksBadge.svelte';
	import LabelChip from './LabelChip.svelte';
	import Avatar from './Avatar.svelte';
	import DatePicker from './DatePicker.svelte';
	import CommentBody from './CommentBody.svelte';
	import GitHubMarkdown from './GitHubMarkdown.svelte';
	import type { GitHubIssueConversation, RecentPullRequest } from '#core/application/ports/github';
	import { PR_STATE_LABEL } from '../tones';
	import { showToast } from '../toasts.svelte';
	import { syncAllProjects, syncStatus } from '../sync-status.svelte';
	import { actionFor } from '../shortcuts';
	import EstimatePicker from './EstimatePicker.svelte';
	import { locale, t } from '../i18n';

	/**
	 * Task detail (redesign 1.1). In the drawer it is one column in a fixed
	 * order: header, action bar, properties in two columns, PRs, description,
	 * time and comments. Full screen it uses two: title, description and
	 * comments on the left; actions, properties, PRs and time in a 320 px
	 * column. "Complete" is the only primary button and is pinned to the bottom.
	 */
	let { taskId, layout = 'full' }: { taskId: string; layout?: 'drawer' | 'full' } = $props();
	const inDrawer = $derived(layout === 'drawer');

	/** "Log time" is collapsed: the history always shows, the forms on request (I). */
	let logOpen = $state(false);
	/** In the drawer, a long description is clipped until "Show all". */
	let descriptionOpen = $state(false);
	let descriptionBox = $state<HTMLElement | null>(null);
	let descriptionTall = $state(false);
	/** The drawer clips a long description at this height (max-h-[240px] below)… */
	const DESCRIPTION_CLAMP_PX = 240;
	/** …but only when clipping hides more than a line or so. */
	const DESCRIPTION_CLAMP_SLACK_PX = 20;
	let commentDraft = $state('');
	let commentSending = $state(false);
	let commentError = $state<string | null>(null);

	$effect(() => {
		void conversation;
		const box = descriptionBox;
		if (box === null) return;
		queueMicrotask(() => (descriptionTall = box.scrollHeight > DESCRIPTION_CLAMP_PX + DESCRIPTION_CLAMP_SLACK_PX));
	});

	async function sendComment() {
		const current = task;
		if (current === null || current.github === null || commentDraft.trim() === '' || commentSending) return;
		commentSending = true;
		const app = await nexus();
		if (app.isErr()) return;
		const sent = await app.value.inbox.comment.execute(current.github.issue.nodeId, 'issue', commentDraft, false);
		commentSending = false;
		if (sent.isErr()) {
			commentError = sent.error.kind === 'NetworkError' ? t('detail.comments.offline') : t('detail.comments.failed', { reason: errorMessage(sent.error) });
			return;
		}
		commentError = null;
		commentDraft = '';
		await loadConversation(current.id.value);
	}

	async function planToday(current: Task) {
		if (plannedToday) return;
		const failure = await planForDay([current.id.value], null);
		error = failure === null ? null : errorMessage(failure);
		if (failure === null) showToast({ kind: 'info', message: t('detail.actions.plannedToday', { title: current.title.value }), action: null });
	}

	async function quickLog(current: Task, minutes: number) {
		if (await act(() => logMinutes(current.id.value, minutes))) showToast({ kind: 'info', message: t('detail.time.logged', { duration: formatMinutes(minutes), title: current.title.value }), action: null });
	}

	const toggleComplete = (current: Task) => act(() => (current.isCompleted ? reopenTask(current.id.value) : completeTask(current.id.value, current.title.value)));

	function onKeydown(event: KeyboardEvent) {
		const current = task;
		if (current === null || event.defaultPrevented) return;
		if (document.querySelector('[data-testid="palette"]') !== null) return;
		if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]') !== null) return;
		const toggleTimer = () => void act(() => toggleTaskTimer(current.id.value));
		const action = actionFor<() => void>(
			{
				'ctrl+enter': toggleTimer,
				d: () => chooseDeepWork(current),
				t: toggleTimer,
				c: () => void copyDescription(),
				arrowup: () => scroll('line-up'),
				arrowdown: () => scroll('line-down'),
				pageup: () => scroll('page-up'),
				pagedown: () => scroll('page-down'),
				home: () => scroll('start'),
				end: () => scroll('end'),
				p: () => void planToday(current),
				i: () => (logOpen = !logOpen),
				x: () => void toggleComplete(current),
				r: () => {
					if (syncStatus.problem !== null) void syncAllProjects();
				}
			},
			event
		);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	async function copyMarkdown(markdown: string, copiedMessage: string) {
		const copied = await copyText(markdown);
		showToast(copied ? { kind: 'info', message: copiedMessage, action: null } : { kind: 'error', message: t('detail.copyFailed'), action: null });
	}

	async function copyDescription() {
		if (conversation.state === 'loading') return;
		if (conversation.state === 'error') {
			showToast({ kind: 'error', message: conversation.message, action: null });
			return;
		}
		const markdown = conversation.state === 'ready' ? conversation.value.description.markdown : '';
		if (markdown.trim() === '') {
			showToast({ kind: 'info', message: t('detail.description.nothingToCopy'), action: null });
			return;
		}
		await copyMarkdown(markdown, t('detail.description.copied'));
	}

	let root = $state<HTMLElement | null>(null);

	function scroll(step: ScrollStep) {
		const box = scrollParent(root);
		if (box !== null) box.scrollTop = scrollTarget(box, step);
	}

	/** Icon for a Project field, by its name. */
	function fieldIcon(name: string) {
		if (/sprint|iteraci/i.test(name)) return Repeat;
		if (/spent|tiempo|time|horas/i.test(name)) return Timer;
		if (/domain|dominio|área|area|component|team|equipo/i.test(name)) return Boxes;
		return Hash;
	}

	let task = $state<Task | null>(null);
	let time = $state<TaskTime | null>(null);
	/** Already in today's plan: "Para hoy" has nothing to do, so it is hidden and P does nothing. */
	let plannedToday = $state(false);
	let columns = $state<readonly KanbanColumn[]>([]);
	/** Priority field options of the task's Project (P0, P1…); empty if it has none. */
	let priorityOptions = $state<readonly PriorityOption[]>([]);
	/** Recent PRs to link: `null` while the list is closed. */
	let recentPrs = $state<{ state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; list: readonly RecentPullRequest[] } | null>(null);

	let allRecentPrs = $state(false);

	async function toggleRecentPrs() {
		allRecentPrs = false;
		if (recentPrs !== null) {
			recentPrs = null;
			return;
		}
		recentPrs = { state: 'loading' };
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.tasks.recentPullRequests.execute();
		if (recentPrs === null) return;
		recentPrs = result.isErr() ? { state: 'error', message: errorMessage(result.error) } : { state: 'ready', list: result.value };
	}

	async function linkPr(prNodeId: string, label: string) {
		recentPrs = null;
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.tasks.linkPullRequest.execute(taskId, prNodeId);
		if (result.isErr()) {
			error = errorMessage(result.error);
			return;
		}
		showToast({ kind: 'info', message: t('detail.prs.linked', { pr: label }), action: null });
		// The PR reaches the task with the download.
		void syncAllProjects();
	}

	/** Issue description and comments: fetched from GitHub when the task opens. */
	let conversation = $state<{ state: 'loading' } | { state: 'none' } | { state: 'error'; message: string } | { state: 'ready'; value: GitHubIssueConversation }>({
		state: 'loading'
	});

	const dateTime = (epochMs: number) => new Date(epochMs).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

	async function loadConversation(id: string) {
		conversation = { state: 'loading' };
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.tasks.conversation.execute(id);
		if (id !== taskId) return;
		conversation = result.isErr()
			? { state: 'error', message: errorMessage(result.error) }
			: result.value === null
				? { state: 'none' }
				: { state: 'ready', value: result.value };
	}

	// Only when the task changes (not on every data change): it is a GitHub request.
	$effect(() => {
		void loadConversation(taskId);
	});

	/** The change being shown: opening the task marks it seen, but it stays on screen. */
	let changed = $state<DescriptionEdit | null>(null);
	$effect(() => {
		const id = taskId;
		const change = descriptionChanges.byTask[id];
		untrack(() => {
			if (changed?.taskId !== id) changed = null;
			if (change === undefined) return;
			changed = change;
			void markDescriptionSeen(id);
			// It arrived with the task already open: what is on screen is the old text.
			if (conversation.state === 'ready') void loadConversation(id);
		});
	});
	let loading = $state(true);
	let error = $state<string | null>(null);
	let notFound = $state(false);
	let now = $state(Date.now());
	/** Block being edited, with the form values. */
	let editing = $state<{ id: string; date: string; start: string; end: string; note: string } | null>(null);
	let newBlock = $state({ date: toLocalDate(Date.now()), start: '', end: '', note: '' });
	/** Quick "Log": day and duration (`45`, `1h30`); `quickBlock` places the block. */
	let quick = $state({ date: toLocalDate(Date.now()), duration: '' });
	const QUICK_MINUTES = [15, 30, 60, 120];
	const quickRange = $derived.by(() => {
		const minutes = parseDuration(quick.duration);
		if (minutes === null) return null;
		const entries = (time?.entries ?? []).flatMap((e) => (e.endedAt === null ? [] : [{ start: e.startedAt.epochMs, end: e.endedAt.epochMs }]));
		return quickBlock({ date: quick.date, minutes, nowEpochMs: now, entries });
	});

	async function logQuick(event: SubmitEvent) {
		event.preventDefault();
		const r = quickRange;
		if (r === null) return act(async () => new ValidationError('duration', t('detail.quickLog.durationInvalid')));
		if (await act(() => logBlock(taskId, r.start, r.end, null))) quick = { date: quick.date, duration: '' };
	}

	onMount(() => {
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(tick);
	});

	async function load(id: string) {
		const app = await nexus();
		if (app.isErr()) return;
		const [found, day] = await Promise.all([app.value.tasks.get.execute(id), app.value.planning.dayView.execute(null)]);
		loading = false;
		if (found.isErr()) {
			notFound = found.error.kind === 'NotFoundError';
			error = notFound ? null : errorMessage(found.error);
			task = null;
			return;
		}
		notFound = false;
		plannedToday = day.isOk() && day.value.plan.taskIds.some((planned) => planned.equals(found.value.id));
		task = found.value;
		const entries = await app.value.timer.entries.execute(id);
		if (entries.isOk()) time = entries.value;
		const configId = found.value.github?.projectConfigId ?? null;
		if (configId !== null) {
			const configs = await app.value.github.projects.configured.execute();
			const config = configs.isOk() ? configs.value.find((c) => c.id.value === configId) : undefined;
			columns = config?.columns ?? [];
			priorityOptions = config?.priority.options ?? [];
		} else {
			columns = [];
			priorityOptions = [];
		}
	}

	/** Changes at midnight, when "today's plan" becomes another one. */
	const today = $derived(toLocalDate(now));

	$effect(() => {
		void dataVersion.value;
		void today;
		void load(taskId);
	});

	async function act(action: () => Promise<AppError | null>): Promise<boolean> {
		const failure = await action();
		error = failure === null ? null : errorMessage(failure);
		return failure === null;
	}

	/** Turns the form day and times into epoch ms, or returns the validation error. */
	function range(date: string, start: string, end: string): { start: number; end: number } | AppError {
		return blockRange(date, start, end) ?? new ValidationError('timeEntry', t('detail.block.rangeInvalid'));
	}

	/** Duration the block will have, shown while typing. */
	function preview(date: string, start: string, end: string): string {
		const r = blockRange(date, start, end);
		return r === null || r.end <= r.start ? '' : formatMinutes((r.end - r.start) / 60_000);
	}

	/** Normalizes the typed time to `hh:mm` on blur (`930` → `09:30`). */
	function normalizeClock(text: string): string {
		const minutes = parseClock(text);
		return minutes === null ? text : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
	}

	async function saveEdit(event: SubmitEvent) {
		event.preventDefault();
		if (editing === null) return;
		const { id, note } = editing;
		const r = range(editing.date, editing.start, editing.end);
		if ('kind' in r) return act(async () => r);
		if (await act(() => adjustBlock(id, r.start, r.end, note))) editing = null;
	}

	async function addBlock(event: SubmitEvent) {
		event.preventDefault();
		const r = range(newBlock.date, newBlock.start, newBlock.end);
		if ('kind' in r) return act(async () => r);
		if (await act(() => logBlock(taskId, r.start, r.end, newBlock.note.trim() === '' ? null : newBlock.note))) {
			newBlock = { date: newBlock.date, start: '', end: '', note: '' };
		}
	}

	const dayLabel = (epochMs: number) => {
		const d = new Date(epochMs);
		const today = new Date();
		const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
		if (d.toDateString() === today.toDateString()) return t('detail.history.today');
		if (d.toDateString() === yesterday.toDateString()) return t('detail.history.yesterday');
		return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
	};

	const field = 'nx-field nx-field-sm';
	const button = 'nx-btn nx-btn-secondary';
</script>

<svelte:window onkeydown={onKeydown} />

{#if loading}
	<div class="flex flex-col gap-4" data-testid="detail-loading">
		<div class="flex flex-col gap-2"><span class="nx-skeleton h-3 w-28"></span><span class="nx-skeleton h-5 w-4/5"></span></div>
		<div class="flex gap-2"><span class="nx-skeleton h-7 w-28"></span><span class="nx-skeleton h-7 w-24"></span></div>
		<div class="grid grid-cols-2 gap-x-4 gap-y-2.5">
			{#each [0, 1, 2, 3, 4, 5] as i (i)}<span class="nx-skeleton h-5"></span>{/each}
		</div>
		<span class="nx-skeleton h-24"></span>
		<span class="nx-skeleton h-16"></span>
	</div>
{:else if notFound}
	<p class="text-[13px] text-text-3" data-testid="detail-not-found">{t('detail.notFound')}</p>
{:else if task !== null}
	{const current = $derived(task)}
	{const running = $derived(timer.running?.taskId === current.id.value)}

	{#snippet sectionTitle(title: string, extra: import('svelte').Snippet | null = null)}
		<div class="flex h-[22px] items-center gap-2">
			<h2 class="text-xs font-semibold">{title}</h2>
			<div class="flex-1"></div>
			{#if extra !== null}{@render extra()}{/if}
		</div>
	{/snippet}

	{#snippet header()}
		<div class="flex flex-col gap-2">
			<div class="flex flex-wrap items-center gap-2">
				{#if current.github !== null}
					<span class="num text-[15px] font-semibold tracking-[-0.01em] text-text-2" data-testid="detail-issue">{current.github.issue.toString()}</span>
					<button type="button" class="nx-btn nx-btn-ghost nx-btn-sm" onclick={() => act(() => openOnGitHub(current.id.value))} data-tip={t('detail.header.openOnGitHubTip')} data-testid="detail-open-github"
						><ExternalLink size={13} strokeWidth={1.75} aria-hidden="true" />{t('detail.header.openOnGitHub')} <Kbd keys={['O']} /></button
					>
				{:else}
					<span class="text-[15px] font-semibold text-text-3" data-testid="detail-issue">{t('common.localTask')}</span>
				{/if}
			</div>
			<h1 class="{inDrawer ? 'text-xl' : 'text-2xl'} leading-snug font-semibold tracking-[-0.015em] {current.isCompleted ? 'text-text-3 line-through' : ''}" data-testid="detail-title">{current.title.value}</h1>
		</div>
	{/snippet}

	{#snippet syncBanner()}
		{#if current.github !== null}
			<SyncErrorBanner
				compact
				testId="detail-sync-error"
				retryTestId="detail-sync-retry"
				lead={t('detail.sync.lead', { number: current.github.issue.number.value })}
				savedCopy={(time) => t('detail.sync.savedCopy', { time })}
				onReconnect={t('detail.sync.onReconnect')}
			/>
		{/if}
	{/snippet}

	{#snippet actionBar()}
		<div class="flex flex-wrap items-center gap-2" data-testid="detail-action-bar">
			<button
				data-tip={running ? t('detail.actions.pauseTip') : t('detail.actions.trackTip')}
				type="button"
				class="nx-btn nx-btn-secondary {running ? 'border-ok/40 text-ok' : ''}"
				onclick={() => act(() => toggleTaskTimer(current.id.value))}
				data-testid="detail-timer"
				data-running={running}
				>{#if running}<Pause size={14} strokeWidth={2} aria-hidden="true" />{t('detail.actions.pause')}{:else}<Play size={14} strokeWidth={2} aria-hidden="true" />{t('detail.actions.track')}{/if} <Kbd keys={['Ctrl', '↵']} /></button
			>
			<button data-tip={t('deepWork.openTip')} type="button" class="nx-btn nx-btn-secondary" onclick={() => chooseDeepWork(current)} data-testid="detail-deep-work"
				><Focus size={14} strokeWidth={1.75} aria-hidden="true" />{t('deepWork.open')} <Kbd keys={['D']} /></button
			>
			{#if !plannedToday}
				<button data-tip={t('detail.actions.planTodayTip')} type="button" class="nx-btn nx-btn-secondary" onclick={() => planToday(current)} data-testid="detail-plan"
					><CalendarPlus size={14} strokeWidth={1.75} aria-hidden="true" />{t('detail.actions.planToday')} <Kbd keys={['P']} /></button
				>
			{/if}
		</div>
	{/snippet}

	{#snippet prop(Icon: typeof Hash, label: string, testId: string, body: import('svelte').Snippet, wide = false)}
		<div class="flex min-h-[30px] min-w-0 items-center gap-2 {wide && inDrawer ? 'col-span-2' : ''}" data-testid={testId}>
			<span class="flex w-[92px] flex-none items-center gap-1.5 text-xs text-text-3" data-testid="detail-cell-label"><Icon size={13} strokeWidth={1.75} aria-hidden="true" />{label}</span>
			<div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[12.5px]">{@render body()}</div>
		</div>
	{/snippet}

	{#snippet props()}
		<div class="grid {inDrawer ? 'grid-cols-2' : 'grid-cols-1'} gap-x-4 gap-y-0.5" data-testid="detail-props">
			{#snippet columnBody()}
				{#if current.github?.projectConfigId}
					<ColumnChip
						current={current.kanbanColumn}
						{columns}
						onMove={(optionId) =>
							act(() => moveTask(current.id.value, optionId, current.kanbanColumn === null ? null : { fromOptionId: current.kanbanColumn.optionId, toName: columns.find((c) => c.optionId === optionId)?.name ?? '' }))}
					/>
					<span class="hidden" data-testid="detail-column">{current.kanbanColumn?.name ?? ''}</span>
				{:else}
					<span class="text-text-3">{t('common.localTask')}</span>
				{/if}
			{/snippet}
			{@render prop(Columns3, t('detail.props.column'), 'detail-cell-column', columnBody)}
			{#snippet priorityBody()}
				<select id="detail-priority" aria-label={t('detail.props.priority')} class="{field} max-w-full" value={current.priority.level} onchange={(e) => act(() => editTask(current.id.value, { priority: e.currentTarget.value }))} data-testid="detail-priority">
					{#if priorityOptions.length > 0}
						<option value="none">{t('labels.priority.none')}</option>
						{#each priorityOptions as o (o.optionId)}<option value={o.level}>{o.name}</option>{/each}
					{:else}
						{#each PRIORITY_LEVELS as level (level)}<option value={level}>{t(`labels.priority.${level}`)}</option>{/each}
					{/if}
				</select>
			{/snippet}
			{@render prop(Flag, t('detail.props.priority'), 'detail-cell-priority', priorityBody)}
			{#snippet estimateBody()}
				<EstimatePicker value={current.estimate?.minutes ?? null} testId="detail-estimate" onpick={(m) => act(() => setEstimate(current.id.value, m === null ? '' : String(m)))} />
			{/snippet}
			{@render prop(Gauge, t('detail.props.estimate'), 'detail-cell-estimate', estimateBody)}
			{#snippet dueBody()}
				{#key current.dueDate?.iso}
					<DatePicker value={current.dueDate?.iso ?? null} testId="detail-due" label={t('detail.props.dueDate')} clearable onpick={(day) => act(() => editTask(current.id.value, { dueDate: day }))} />
				{/key}
			{/snippet}
			{@render prop(CalendarDays, t('detail.props.dueDate'), 'detail-cell-due', dueBody, true)}
			{#each current.details.fields as f (f.name)}
				{#snippet fieldBody()}<span class="truncate" data-tip="{f.name}: {f.value}" data-testid="detail-field-value">{f.value}</span>{/snippet}
				{@render prop(fieldIcon(f.name), f.name, 'detail-field', fieldBody)}
			{/each}
			{#if current.details.assignees.length > 0}
				{#snippet assigneesBody()}
					<span class="flex flex-none items-center">{#each current.details.assignees.slice(0, 3) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}</span>
					<span class="truncate text-text-2" data-tip={current.details.assignees.map((l) => `@${l}`).join(', ')}>@{current.details.assignees[0]}{current.details.assignees.length > 1 ? ` +${current.details.assignees.length - 1}` : ''}</span>
				{/snippet}
				{@render prop(Users, t('detail.props.assignees'), 'detail-cell-assignees', assigneesBody)}
			{/if}
			{#if current.details.labels.length > 0}
				{#snippet labelsBody()}{#each current.details.labels as label (label.name)}<LabelChip {label} />{/each}{/snippet}
				{@render prop(Tag, t('detail.props.labels'), 'detail-cell-labels', labelsBody)}
			{/if}
		</div>
	{/snippet}

	{#snippet prs()}
		{#if current.github !== null}
			<section class="flex flex-col gap-2" data-testid="detail-prs">
				{#snippet linkButton()}
					<div class="relative">
						<button
							data-tip={t('detail.prs.linkTip')}
							type="button"
							class="nx-btn nx-btn-ghost nx-btn-sm"
							onclick={toggleRecentPrs}
							data-testid="detail-link-pr"><Plus size={13} strokeWidth={2} aria-hidden="true" />{t('detail.prs.link')}</button
						>
						{#if recentPrs !== null}
							<div class="absolute top-7 right-0 z-30 w-[380px] max-w-[80vw] rounded-lg border border-border bg-surface p-1.5 shadow-2" role="dialog" aria-label={t('detail.prs.recent')} data-testid="recent-prs">
								{#if recentPrs.state === 'loading'}
									<p class="px-2 py-1.5 text-[12.5px] text-text-3">{t('detail.prs.loading')}</p>
								{:else if recentPrs.state === 'error'}
									<p class="px-2 py-1.5 text-[12.5px] text-err">{recentPrs.message}</p>
								{:else}
									{const linkable = $derived(recentPrs.list.filter((p) => !current.linkedPullRequests.some((l) => l.nodeId === p.nodeId)))}
									{const candidates = $derived(allRecentPrs ? linkable : linkable.filter((p) => !p.closesAnIssue))}
									<div class="max-h-[320px] overflow-y-auto">
										{#each candidates as pr (pr.nodeId)}
											<button
												type="button"
												class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-hover"
												data-tip={t('detail.prs.linkOneTip', { pr: `${pr.repository}#${pr.number}` })}
												onclick={() => linkPr(pr.nodeId, `${pr.repository}#${pr.number}`)}
												data-testid="recent-pr"
												data-pr-id={pr.nodeId}
												><span class="num flex-none text-text-3">{pr.repository}#{pr.number}</span><span class="min-w-0 flex-1 truncate" data-testid="recent-pr-title">{pr.title}</span><span
													class="flex-none text-[11px] text-text-3">{#if pr.closesAnIssue}<span data-testid="recent-pr-linked">{t('detail.prs.linkedElsewhere')}</span> · {/if}{PR_STATE_LABEL[pr.state]}</span
												></button
											>
										{:else}
											<p class="px-2 py-1.5 text-[12.5px] text-text-3" data-testid="recent-prs-empty">{t('detail.prs.noRecent')}</p>
										{/each}
									</div>
									{#if candidates.length < linkable.length}
										<button
											type="button"
											class="mt-1 flex w-full items-center rounded-md border-t border-border px-2 py-1.5 text-left text-[12.5px] text-text-2 hover:bg-hover hover:text-text"
											data-tip={t('detail.prs.showAllTip')}
											onclick={() => (allRecentPrs = true)}
											data-testid="recent-prs-all">{t('detail.prs.showAll', { count: linkable.length })}</button
										>
									{/if}
								{/if}
							</div>
						{/if}
					</div>
				{/snippet}
				{@render sectionTitle(t('detail.prs.title'), linkButton)}
				{#each current.linkedPullRequests as pr (pr.nodeId)}
					<div class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-elevated px-3 py-[9px]">
						<PrBadge {pr} taskId={current.id.value} testId="detail-pr" />
						<span class="min-w-0 flex-1 truncate text-[12.5px] text-text-2" data-tip={pr.title}>{pr.branch ?? pr.title}</span>
						{#if pr.checks}<ChecksBadge checks={pr.checks} />{/if}
					</div>
				{:else}
					<p class="text-[12.5px] text-text-3" data-testid="detail-prs-empty"><GitPullRequest size={13} strokeWidth={1.75} class="mr-1 inline" aria-hidden="true" />{t('detail.prs.empty')}</p>
				{/each}
			</section>
		{/if}
	{/snippet}

	{#snippet description()}
		{#if current.github !== null}
			<section class="flex flex-col gap-2" data-testid="detail-conversation">
				{#snippet copyButton()}
					{#if conversation.state === 'ready' && conversation.value.description.markdown.trim() !== ''}
						{const markdown = $derived(conversation.value.description.markdown)}
						<button
							type="button"
							class="nx-btn nx-btn-ghost nx-btn-sm"
							data-tip={t('detail.description.copyTip')}
							onclick={() => copyMarkdown(markdown, t('detail.description.copied'))}
							data-testid="detail-copy-description"><Copy size={13} strokeWidth={1.75} aria-hidden="true" />{t('detail.description.copy')}</button
						>
					{/if}
				{/snippet}
				{@render sectionTitle(t('detail.description.title'), copyButton)}
				{#if changed !== null && changed.editedAtEpochMs !== null}
					<p class="flex items-center gap-2 rounded-md bg-accent-bg px-3 py-2 text-[12.5px]" role="status" data-testid="detail-description-changed"
						><FilePenLine size={14} strokeWidth={1.75} class="flex-none text-accent" aria-hidden="true" />{t('labels.descriptionChanged.banner', { editor: editorName(changed.editor), date: dateTime(changed.editedAtEpochMs) })}</p
					>
				{/if}
				{#if conversation.state === 'loading'}
					<div class="flex flex-col gap-2 rounded-lg border border-border bg-elevated px-3.5 py-3" data-testid="conversation-loading">
						<span class="nx-skeleton h-3 w-3/4"></span><span class="nx-skeleton h-3 w-1/2"></span>
					</div>
				{:else if conversation.state === 'error'}
					<p class="flex items-center gap-2 text-[12.5px] text-text-3" data-testid="conversation-error">
						{t('detail.description.loadFailed', { reason: conversation.message })}
						<button data-tip={t('detail.description.retryTip')} type="button" class="nx-btn nx-btn-ghost nx-btn-sm" onclick={() => loadConversation(current.id.value)}>{t('common.retry')}</button>
					</p>
				{:else if conversation.state === 'ready'}
					{const c = $derived(conversation.value)}
					{const clamp = $derived(inDrawer && descriptionTall && !descriptionOpen)}
					<div class="relative rounded-lg border border-border bg-elevated {inDrawer ? 'px-3.5 py-3' : 'px-[18px] py-3.5'}">
						<div bind:this={descriptionBox} class={clamp ? 'max-h-[240px] overflow-hidden' : ''}>
							{#if c.description.bodyHtml.trim() === ''}
								<p class="text-[12.5px] text-text-3" data-testid="detail-description-empty">{t('detail.description.empty')}</p>
							{:else}
								<GitHubMarkdown html={c.description.bodyHtml} testId="detail-description" />
							{/if}
						</div>
						{#if inDrawer && descriptionTall}
							<div class="{clamp ? 'absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-elevated pt-8' : 'mt-1'} flex justify-end rounded-b-lg px-3 pb-1.5">
								<button
									type="button"
									class="nx-btn nx-btn-ghost nx-btn-sm text-accent"
									data-tip={clamp ? t('detail.description.showAllTip') : t('detail.description.showLessTip')}
									onclick={() => (descriptionOpen = !descriptionOpen)}
									data-testid="detail-description-more">{clamp ? t('detail.description.showAll') : t('detail.description.showLess')}</button
								>
							</div>
						{/if}
					</div>
				{/if}
			</section>
		{/if}
	{/snippet}

	{#snippet comments()}
		{#if current.github !== null && conversation.state === 'ready'}
			{const c = $derived(conversation.value)}
			<section class="flex flex-col gap-2" data-testid="detail-comments">
				<div class="flex h-[22px] items-center gap-2">
					<h2 class="text-xs font-semibold">{t('detail.comments.title')} · <span class="num" data-testid="detail-comment-count">{c.totalComments}</span></h2>
				</div>
				{#if c.totalComments > c.comments.length}
					<p class="text-[11.5px] text-text-3">{t('detail.comments.onlyRecent', { count: c.comments.length })}</p>
				{/if}
				<ol class="flex flex-col gap-2.5">
					{#each c.comments as comment (comment.url)}
						<li class="flex gap-2.5" data-testid="detail-comment">
							{#if comment.author !== null}<span class="mt-0.5 flex-none"><Avatar login={comment.author} size={26} /></span>{:else}<span class="size-[26px] flex-none"></span>{/if}
							<div class="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-border bg-elevated px-3 py-2">
								<p class="flex items-center gap-2 text-xs">
									<span class="font-semibold" data-testid="comment-author">{comment.author ?? t('detail.comments.someone')}</span>
									<span class="num text-text-3">{dateTime(comment.createdAtEpochMs)}</span>
									<span class="flex-1"></span>
									{#if comment.markdown.trim() !== ''}
										<button
											type="button"
											class="nx-icon-btn nx-icon-btn-sm"
											aria-label={t('detail.comments.copyLabel')}
											data-tip={t('detail.comments.copyTip')}
											onclick={() => copyMarkdown(comment.markdown, t('detail.comments.copied'))}
											data-testid="comment-copy"><Copy size={13} strokeWidth={1.75} /></button
										>
									{/if}
								</p>
								<CommentBody {comment} testId="comment-body" />
							</div>
						</li>
					{:else}
						<li class="text-[12.5px] text-text-3" data-testid="detail-comments-empty">{t('detail.comments.empty')}</li>
					{/each}
				</ol>
				<form
					class="flex flex-col gap-2"
					onsubmit={(e) => {
						e.preventDefault();
						void sendComment();
					}}
					data-testid="detail-comment-form"
				>
					{#if commentError !== null}
						<p class="rounded-md bg-err-bg px-3 py-2 text-[12.5px] text-err" role="alert" data-testid="detail-comment-error">{commentError}</p>
					{/if}
					<textarea
						bind:value={commentDraft}
						onkeydown={(e) => {
							if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
								e.preventDefault();
								e.stopPropagation();
								void sendComment();
							}
						}}
						rows="2"
						placeholder={t('detail.comments.placeholder')}
						aria-label={t('detail.comments.inputLabel')}
						class="min-h-10 w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2 text-[13px] outline-none placeholder:text-text-3 focus:border-accent-solid"
						data-testid="detail-comment-input"
					></textarea>
					{#if commentDraft.trim() !== ''}
						<div class="flex justify-end">
							<button type="submit" class="nx-btn nx-btn-secondary nx-btn-sm" disabled={commentSending} data-tip={t('detail.comments.sendTip')} data-testid="detail-comment-send"
								><Send size={13} strokeWidth={1.75} aria-hidden="true" />{t('detail.comments.send')} <Kbd keys={['Ctrl', '↵']} /></button
							>
						</div>
					{/if}
				</form>
			</section>
		{/if}
	{/snippet}

	{#snippet timeSection()}
		{const closedMs = $derived((time?.entries ?? []).reduce((sum, e) => sum + (e.endedAt === null || e.range === null ? 0 : e.range.durationMs), 0))}
		{const blockMs = $derived(running && timer.running !== null ? Math.max(0, now - timer.running.startedAtEpochMs) : 0)}
		{const totalMs = $derived(closedMs + blockMs)}
		{const estimateMs = $derived(current.estimate === null ? null : current.estimate.minutes * 60_000)}
		{const blocks = $derived((time?.entries ?? []).length)}
		<section class="flex flex-col gap-2">
			{@render sectionTitle(t('detail.time.title'))}
			<div class="flex flex-col gap-2.5 rounded-lg border px-3.5 py-3 {running ? 'border-ok/30 bg-ok-bg' : 'border-border bg-elevated'}" data-testid="detail-time-hero">
				<div class="flex flex-wrap items-center gap-3.5">
					<div class="flex flex-col gap-px">
						<span class="text-[11.5px] text-text-3">{t('detail.time.total')}</span>
						<span class="num {inDrawer ? 'text-2xl' : 'text-[26px]'} leading-tight font-semibold tracking-[-0.02em] {running ? 'text-ok' : ''}" data-testid="detail-total" data-ms={totalMs}>{formatClock(totalMs)}</span>
					</div>
					<div class="flex-1"></div>
					<div class="flex flex-col gap-px">
						<span class="text-[11.5px] text-text-3">{t('detail.time.history')}</span>
						<span class="text-[12.5px] text-text-2"><span class="num" data-testid="detail-tracked">{formatMinutes(time?.trackedMinutes ?? 0)}</span> · {t('detail.time.blocks', blocks)}</span>
					</div>
					<button
						type="button"
						class="nx-btn nx-btn-secondary"
						aria-expanded={logOpen}
						data-tip={logOpen ? t('detail.time.logHideTip') : t('detail.time.logShowTip')}
						onclick={() => (logOpen = !logOpen)}
						data-testid="detail-log-toggle"><Clock size={14} strokeWidth={1.75} aria-hidden="true" />{t('detail.time.log')} <Kbd keys={['I']} /><ChevronDown size={13} strokeWidth={1.75} class={logOpen ? 'rotate-180' : ''} aria-hidden="true" /></button
					>
				</div>
				{#if running && timer.running !== null}
					<p class="flex items-center gap-1.5 text-xs text-ok"><span class="size-[7px] rounded-full bg-ok" aria-hidden="true"></span>{t('detail.time.running')} · <span class="num" data-testid="detail-block">{formatClock(blockMs)}</span> {t('detail.time.inThisBlock')}</p>
				{/if}
				{#if estimateMs !== null}
					{const ratio = $derived(estimateMs === 0 ? 1 : totalMs / estimateMs)}
					<div class="h-1.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
						<div class="h-full rounded-full {ratio > 1 ? 'bg-err' : running ? 'bg-ok' : 'bg-accent-solid'}" style="width: {Math.min(100, ratio * 100)}%"></div>
					</div>
					<p class="num -mt-1 text-[11.5px] {ratio > 1 ? 'text-err' : 'text-text-3'}" data-testid="detail-vs-estimate">
						{t('detail.time.vsEstimate', { percent: Math.round(ratio * 100), estimate: formatMinutes(current.estimate!.minutes) })}{ratio > 1 ? t('detail.time.over', { over: formatMinutes((totalMs - estimateMs) / 60_000) }) : ''}
					</p>
				{/if}
				<div class="h-px bg-border"></div>
				<div class="flex flex-wrap items-center gap-1.5">
					{#each QUICK_MINUTES as m (m)}
						<button
							type="button"
							class="num inline-flex h-6 items-center rounded-full border border-border-strong px-[9px] text-xs text-text-2 hover:bg-hover hover:text-text"
							data-tip={t('detail.time.quickTip', { duration: formatMinutes(m) })}
							onclick={() => quickLog(current, m)}
							data-testid="detail-quick"
							data-minutes={m}>+{formatMinutes(m)}</button
						>
					{/each}
				</div>
			</div>

			{#if logOpen}
				<form class="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-[12.5px]" onsubmit={logQuick} data-testid="quick-log">
					<span class="font-medium text-text-2">{t('detail.quickLog.title')}</span>
					{#each QUICK_MINUTES as m (m)}
						<button
							type="button"
							data-tip={t('detail.quickLog.presetTip', { duration: formatMinutes(m) })}
							class="num inline-flex h-7 items-center rounded-full border px-2.5 {parseDuration(quick.duration) === m ? 'border-accent bg-accent-bg text-accent' : 'border-border text-text-2 hover:border-border-strong hover:text-text'}"
							onclick={() => (quick.duration = formatMinutes(m))}
							data-testid="quick-log-preset"
							data-minutes={m}>{formatMinutes(m)}</button
						>
					{/each}
					<input class="{field} num w-20" placeholder="1h30" bind:value={quick.duration} aria-label={t('detail.quickLog.durationLabel')} data-testid="quick-log-duration" />
					<DatePicker bind:value={quick.date} testId="quick-log-date" label={t('detail.quickLog.day')} />
					<button
						type="submit"
						data-tip={t('detail.quickLog.addTip')}
						class="nx-btn nx-btn-secondary"
						disabled={quickRange === null}
						data-testid="quick-log-add">{t('detail.quickLog.add')}</button
					>
					{#if quickRange !== null}
						<span class="num text-text-3" data-testid="quick-log-preview">{formatTime(quickRange.start)} – {formatTime(quickRange.end)}</span>
					{/if}
				</form>
				<form class="flex flex-wrap items-center gap-2 text-xs text-text-3" onsubmit={addBlock}>
					<span>{t('detail.block.exactHours')}</span>
					<DatePicker bind:value={newBlock.date} testId="entry-new-date" label={t('detail.block.day')} />
					<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="9:00" bind:value={newBlock.start} onblur={() => (newBlock.start = normalizeClock(newBlock.start))} aria-label={t('detail.block.startLabel')} data-testid="entry-new-start" />
					<span>–</span>
					<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="10:30" bind:value={newBlock.end} onblur={() => (newBlock.end = normalizeClock(newBlock.end))} aria-label={t('detail.block.endLabel')} data-testid="entry-new-end" />
					<span class="num w-14 text-text-3" data-testid="entry-new-preview">{preview(newBlock.date, newBlock.start, newBlock.end)}</span>
					<input placeholder={t('detail.block.notePlaceholder')} class={field} bind:value={newBlock.note} aria-label={t('detail.block.noteLabel')} data-testid="entry-new-note" />
					<button data-tip={t('detail.block.addTip')} type="submit" class="nx-btn nx-btn-secondary" data-testid="entry-new-add">{t('detail.block.add')}</button>
				</form>
			{/if}

			<ul class="overflow-hidden rounded-lg border border-border" data-testid="detail-history">
				{#each time?.entries ?? [] as entry (entry.id.value)}
					<li class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2 text-[12.5px] last:border-b-0" data-testid="time-entry">
						{#if editing?.id === entry.id.value}
							<form class="flex flex-wrap items-center gap-2" onsubmit={saveEdit}>
								<DatePicker bind:value={editing.date} testId="entry-date" />
								<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="9:00" bind:value={editing.start} onblur={() => editing && (editing.start = normalizeClock(editing.start))} aria-label={t('detail.history.startLabel')} data-testid="entry-start" />
								<span class="text-text-3">–</span>
								<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="10:30" bind:value={editing.end} onblur={() => editing && (editing.end = normalizeClock(editing.end))} aria-label={t('detail.history.endLabel')} data-testid="entry-end" />
								<span class="num w-14 text-text-3" data-testid="entry-preview">{preview(editing.date, editing.start, editing.end)}</span>
								<input placeholder={t('detail.block.notePlaceholder')} class={field} bind:value={editing.note} aria-label={t('detail.history.noteLabel')} data-testid="entry-note" />
								<button data-tip={t('detail.history.saveTip')} type="submit" class="nx-btn nx-btn-secondary" data-testid="entry-save">{t('detail.history.save')}</button>
								<button data-tip={t('detail.history.cancelTip')} type="button" class="nx-btn nx-btn-ghost" onclick={() => (editing = null)}>{t('common.cancel')}</button>
							</form>
						{:else}
							<span class="num w-36 text-text-2" data-testid="entry-range"
								>{dayLabel(entry.startedAt.epochMs)} {formatTime(entry.startedAt.epochMs)} – {entry.endedAt === null ? t('detail.history.running') : formatTime(entry.endedAt.epochMs)}</span
							>
							<span class="rounded-sm border border-border px-1 text-[10.5px] text-text-3">{entry.source === 'timer' ? t('detail.history.sourceTimer') : t('detail.history.sourceManual')}</span>
							<span class="min-w-0 flex-1 truncate text-text-3">{entry.note ?? ''}</span>
							<span class="num w-16 text-right" data-testid="entry-duration">{entry.range === null ? '' : formatMinutes(entry.range.durationMs / 60_000)}</span>
							{#if entry.endedAt !== null}
								<button
									data-tip={t('detail.history.editTip')}
									type="button"
									class="text-xs text-text-3 hover:text-text"
									onclick={() =>
										(editing = {
											id: entry.id.value,
											date: toLocalDate(entry.startedAt.epochMs),
											start: toClockInput(entry.startedAt.epochMs),
											end: toClockInput(entry.endedAt!.epochMs),
											note: entry.note ?? ''
										})}
									data-testid="entry-edit">{t('detail.history.edit')}</button
								>
								<button
									data-tip={t('detail.history.deleteTip')}
									type="button"
									class="text-xs text-text-3 hover:text-err"
									onclick={() => act(() => deleteBlock(entry.id.value, { taskId: current.id.value, start: entry.startedAt.epochMs, end: entry.endedAt!.epochMs, note: entry.note }))}
									data-testid="entry-delete">{t('detail.history.delete')}</button
								>
							{/if}
						{/if}
					</li>
				{:else}
					<li class="px-3 py-3 text-center text-xs text-text-3" data-testid="entries-empty">{t('detail.history.empty')}</li>
				{/each}
			</ul>
		</section>
	{/snippet}

	{#snippet footer()}
		<div
			class="sticky bottom-0 z-10 flex h-14 flex-none items-center gap-2.5 border-t border-border bg-surface {inDrawer ? '-mx-5 px-5' : '-mx-8 px-8'}"
			data-testid="detail-actions"
		>
			<span class="text-xs text-text-3" data-testid="detail-edited">{isJustNow(current.updatedAt.epochMs, now) ? t('detail.footer.editedNow') : t('detail.footer.editedAgo', { age: age(current.updatedAt.epochMs, now) })}</span>
			<div class="flex-1"></div>
			<button
				data-tip={current.isCompleted ? t('detail.footer.reopenTip') : t('detail.footer.completeTip')}
				type="button"
				class="inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-[13px] font-semibold {current.isCompleted ? 'bg-err text-on-err hover:bg-err/90' : 'bg-ok text-on-ok hover:bg-ok/90'}"
				onclick={() => toggleComplete(current)}
				data-testid="detail-complete"
				data-completed={current.isCompleted}
				>{#if current.isCompleted}<RotateCcw size={14} strokeWidth={2} aria-hidden="true" />{t('detail.footer.reopen')}{:else}<Check size={14} strokeWidth={2.25} aria-hidden="true" />{t('detail.footer.complete')}{/if}</button
			>
		</div>
	{/snippet}

	{#if inDrawer}
		<div bind:this={root} class="flex flex-col gap-4 pb-5" data-testid="detail-body" data-layout="drawer">
			{@render header()}
			{@render syncBanner()}
			{@render actionBar()}
			{@render props()}
			{@render prs()}
			{@render description()}
			{@render timeSection()}
			{@render comments()}
		</div>
	{:else}
		<div bind:this={root} class="flex items-start gap-6 pb-6" data-testid="detail-body" data-layout="full">
			<div class="flex min-w-0 flex-1 flex-col gap-5">
				{@render header()}
				{@render syncBanner()}
				{@render description()}
				{@render comments()}
			</div>
			<div class="flex w-[320px] flex-none flex-col gap-[18px] border-l border-border pl-6" data-testid="detail-side">
				{@render actionBar()}
				{@render props()}
				{@render prs()}
				{@render timeSection()}
			</div>
		</div>
	{/if}
	{@render footer()}
{/if}

{#if error !== null}
	<p class="mt-4 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="detail-error">{error}</p>
{/if}
