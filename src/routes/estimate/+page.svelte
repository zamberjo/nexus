<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { Check, CheckCheck } from '@lucide/svelte';
	import type { Task } from '#core/domain/task/task';
	import { nexus } from '#ui/nexus';
	import { errorMessage } from '#ui/error-message';
	import { dataVersion } from '#ui/data-version.svelte';
	import { formatMinutes, parseDuration } from '#ui/format';
	import { preferences } from '#ui/preferences.svelte';
	import { actionFor, isTyping } from '#ui/shortcuts';
	import { openTask, taskHref } from '#ui/drawer';
	import { setEstimate } from '#ui/task-actions';
	import { unestimatedTasks } from '#ui/unestimated';
	import { syncAllProjects, syncStatus } from '#ui/sync-status.svelte';
	import Kbd from '#ui/components/Kbd.svelte';
	import SyncErrorBanner from '#ui/components/SyncErrorBanner.svelte';
	import ColumnChip from '#ui/components/ColumnChip.svelte';
	import { t } from '#ui/i18n';

	/**
	 * Estimate in one go what is yours and has no estimate (redesign 1.1): one row
	 * per task with the one-click estimates and «otra…». What you estimate stays
	 * in the list with its check while you stay here, and the progress shows at
	 * the top. Keyboard: J/K to move, 1–9 to estimate, S to skip and E to type
	 * another amount.
	 */
	let rows = $state<readonly Task[] | null>(null);
	/** This session's tasks, in the order they appeared: estimated ones don't leave the list. */
	let seen: string[] = [];
	let skipped = $state<ReadonlySet<string>>(new Set());
	let selected = $state(0);
	let error = $state<string | null>(null);
	let custom = $state<Record<string, string>>({});

	$effect(() => {
		void dataVersion.value;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const [inbox, connection] = await Promise.all([app.value.tasks.inbox.execute(), app.value.github.connection.execute()]);
			if (inbox.isErr()) {
				error = errorMessage(inbox.error);
				return;
			}
			const viewer = connection.isOk() && connection.value.status === 'connected' ? connection.value.account.login : null;
			const pending = unestimatedTasks(inbox.value.tasks, viewer);
			const byId = new Map(inbox.value.tasks.map((t) => [t.id.value, t]));
			for (const t of pending) if (!seen.includes(t.id.value)) seen.push(t.id.value);
			seen = seen.filter((id) => byId.has(id) && !byId.get(id)!.isCompleted);
			rows = seen.map((id) => byId.get(id)!);
			selected = Math.min(selected, Math.max(0, rows.length - 1));
		})();
	});

	const estimated = $derived((rows ?? []).filter((t) => t.estimate !== null));
	const estimatedMinutes = $derived(estimated.reduce((sum, t) => sum + (t.estimate?.minutes ?? 0), 0));
	const presets = $derived(preferences.value.estimatePresetsMinutes);

	/** The next row neither estimated nor skipped after `from` (or the same one if there is none). */
	function nextPending(from: number): number {
		const list = rows ?? [];
		for (let i = 1; i <= list.length; i++) {
			const index = (from + i) % list.length;
			const t = list[index]!;
			if (t.estimate === null && !skipped.has(t.id.value)) return index;
		}
		return from;
	}

	async function estimate(index: number, minutes: number | null) {
		const task = rows?.[index];
		if (task === undefined) return;
		const failure = await setEstimate(task.id.value, minutes === null ? '' : String(minutes));
		error = failure === null ? null : errorMessage(failure);
		if (failure === null) {
			custom = { ...custom, [task.id.value]: '' };
			if (index === selected) selected = nextPending(index);
		}
	}

	function skip(index: number) {
		const task = rows?.[index];
		if (task === undefined) return;
		const next = new Set(skipped);
		if (next.has(task.id.value)) next.delete(task.id.value);
		else next.add(task.id.value);
		skipped = next;
		if (index === selected && next.has(task.id.value)) selected = nextPending(index);
	}

	function submitCustom(event: SubmitEvent, index: number, task: Task) {
		event.preventDefault();
		const minutes = parseDuration(custom[task.id.value] ?? '');
		if (minutes === null) return;
		(event.currentTarget as HTMLFormElement).querySelector('input')?.blur();
		void estimate(index, minutes);
	}

	const SHORTCUTS: Record<string, () => void> = {
		j: () => (selected = Math.min(selected + 1, (rows?.length ?? 1) - 1)),
		arrowdown: () => (selected = Math.min(selected + 1, (rows?.length ?? 1) - 1)),
		k: () => (selected = Math.max(selected - 1, 0)),
		arrowup: () => (selected = Math.max(selected - 1, 0)),
		s: () => skip(selected),
		enter: () => {
			const task = rows?.[selected];
			if (task !== undefined) void openTask(task.id.value);
		},
		e: () => void tick().then(() => document.querySelector<HTMLInputElement>('[data-testid="unestimated-row"][data-selected="true"] [data-testid="unestimated-custom"]')?.focus()),
		r: () => {
			if (syncStatus.problem !== null) void syncAllProjects();
		}
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		const digit = /^[1-9]$/.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey ? Number(event.key) : null;
		if (digit !== null && !isTyping(event.target)) {
			const minutes = presets[digit - 1];
			if (rows?.[selected] !== undefined && minutes !== undefined) {
				event.preventDefault();
				void estimate(selected, minutes);
			}
			return;
		}
		if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.closest('a, button, input') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<main class="flex h-full flex-col">
	<div class="min-h-0 flex-1 overflow-y-auto px-7 pt-6 pb-6">
		<div class="mx-auto flex w-full max-w-[1000px] flex-col gap-4">
			<div class="flex flex-wrap items-end gap-3">
				<div class="flex flex-col gap-0.5">
					<h1 class="text-xl font-semibold tracking-[-0.015em]">{t('estimate.title')}</h1>
					<p class="text-[12.5px] text-text-2">
						{t('estimate.intro')} <Kbd keys={['J']} /> <Kbd keys={['K']} /> {t('estimate.introAnd')} <Kbd keys={['1', String(Math.min(9, presets.length))]} />.
					</p>
				</div>
				<div class="flex-1"></div>
				{#if rows !== null && rows.length > 0}
					<div class="flex w-[200px] flex-col gap-1" data-testid="unestimated-progress">
						<div class="flex text-[11.5px] text-text-3">
							<span class="flex-1" data-testid="unestimated-progress-text">{t('estimate.progress', { done: estimated.length, total: rows.length })}</span>
							<span class="num" data-testid="unestimated-progress-sum">{formatMinutes(estimatedMinutes)}</span>
						</div>
						<div class="relative h-1.5 rounded-[3px] bg-hover">
							<div class="absolute inset-y-0 left-0 rounded-[3px] bg-ok transition-[width]" style="width: {(estimated.length / rows.length) * 100}%"></div>
						</div>
					</div>
				{/if}
			</div>

			<SyncErrorBanner
				testId="unestimated-sync-error"
				savedCopy={(time) => t('estimate.sync.savedCopy', { time })}
				onReconnect={t('estimate.sync.onReconnect')}
			/>
			{#if error !== null}<p class="text-[12px] text-err" role="alert" data-testid="unestimated-error">{error}</p>{/if}

			{#if rows === null}
				<div class="overflow-hidden rounded-lg border border-border bg-elevated" data-testid="unestimated-loading">
					{#each [0, 1, 2, 3] as i (i)}
						<div class="flex min-h-[62px] items-center gap-3.5 border-b border-border px-3.5 last:border-b-0">
							<span class="nx-skeleton size-[18px] rounded-full"></span>
							<div class="flex flex-1 flex-col gap-2"><span class="nx-skeleton h-3" style="width: {[52, 38, 60, 44][i]}%"></span><span class="nx-skeleton h-2.5 w-28"></span></div>
							{#each [0, 1, 2, 3, 4] as j (j)}<span class="nx-skeleton h-[26px] w-11 rounded-full"></span>{/each}
						</div>
					{/each}
				</div>
			{:else if rows.length === 0}
				<div class="mx-auto mt-12 flex max-w-[380px] flex-col items-center gap-2.5 text-center" data-testid="unestimated-empty">
					<span class="inline-flex size-14 items-center justify-center rounded-full bg-ok-bg text-ok"><CheckCheck size={26} strokeWidth={1.75} aria-hidden="true" /></span>
					<p class="text-lg font-semibold">{t('estimate.empty.title')}</p>
					<p class="text-[13px] text-text-2">{t('estimate.empty.body')}</p>
					<button type="button" class="nx-btn nx-btn-secondary mt-1" data-tip={t('estimate.empty.goTodayTip')} onclick={() => goto('/')} data-testid="unestimated-go-today">{t('estimate.empty.goToday')} <Kbd keys={['Alt', '1']} /></button>
				</div>
			{:else}
				<span class="hidden" data-testid="unestimated-count">{rows.length - estimated.length}</span>
				<ul class="overflow-hidden rounded-lg border border-border bg-elevated">
					{#each rows as task, i (task.id.value)}
						{const done = $derived(task.estimate !== null)}
						{const isSkipped = $derived(skipped.has(task.id.value) && !done)}
						{const isSelected = $derived(i === selected)}
						<li
							class="flex min-h-[62px] flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-border px-3.5 py-2 last:border-b-0 {isSelected ? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]' : ''} {isSkipped ? 'opacity-60' : ''}"
							data-testid="unestimated-row"
							data-task-id={task.id.value}
							data-selected={isSelected}
							data-estimated={done}
							data-skipped={isSkipped}
							onclick={() => (selected = i)}
							role="presentation"
						>
							{#if done}
								<span class="inline-flex size-[18px] flex-none items-center justify-center rounded-full bg-ok text-on-ok" data-tip={t('estimate.row.estimated')} data-testid="unestimated-check"><Check size={12} strokeWidth={3} /></span>
							{:else}
								<span class="size-[18px] flex-none rounded-full border-[1.5px] border-dashed border-border-strong" aria-hidden="true"></span>
							{/if}
							<div class="flex min-w-[180px] flex-1 flex-col gap-1">
								<a href={taskHref(task.id.value)} class="truncate text-sm font-medium hover:underline {isSkipped ? 'text-text-3' : ''}" data-tip={t('estimate.row.openTip', { title: task.title.value })} data-testid="unestimated-title">{task.title.value}</a>
								<div class="flex items-center gap-2">
									<span class="num text-[11.5px] text-text-3">{task.github?.issue.toString() ?? t('estimate.row.local')}</span>
									<ColumnChip current={task.kanbanColumn} />
								</div>
							</div>
							<div class="flex flex-none flex-wrap items-center justify-end gap-1.5">
								{#each presets as minutes, p (minutes)}
									{const chosen = $derived(task.estimate?.minutes === minutes)}
									<button
										type="button"
										class="num inline-flex h-[26px] items-center gap-[5px] rounded-full border px-2.5 text-xs font-medium {chosen
											? 'border-accent-solid bg-accent-solid font-semibold text-on-accent'
											: 'border-border-strong bg-surface text-text-2 hover:bg-hover hover:text-text'}"
										data-tip={p < 9 ? t('estimate.row.presetTipWithKey', { duration: formatMinutes(minutes), key: p + 1 }) : t('estimate.row.presetTip', { duration: formatMinutes(minutes) })}
										aria-pressed={chosen}
										onclick={() => estimate(i, minutes)}
										data-testid="unestimated-preset"
										data-minutes={minutes}
										>{formatMinutes(minutes)}{#if isSelected && !done && p < 9}<span class="text-[10px] opacity-70">{p + 1}</span>{/if}</button
									>
								{/each}
								<form class="flex" onsubmit={(e) => submitCustom(e, i, task)}>
									<input
										class="num h-[26px] w-16 rounded-md border border-control bg-surface px-2 text-xs text-text outline-none placeholder:text-text-3 focus:border-accent-solid aria-invalid:border-err"
										placeholder={t('estimate.row.customPlaceholder')}
										aria-label={t('estimate.row.customLabel')}
										aria-invalid={(custom[task.id.value] ?? '').trim() !== '' && parseDuration(custom[task.id.value] ?? '') === null}
										value={custom[task.id.value] ?? (done && !presets.includes(task.estimate!.minutes) ? formatMinutes(task.estimate!.minutes) : '')}
										oninput={(e) => (custom = { ...custom, [task.id.value]: e.currentTarget.value })}
										onfocus={() => (selected = i)}
										onkeydown={(e) => {
											if (e.key === 'Escape') e.currentTarget.blur();
										}}
										data-testid="unestimated-custom"
									/>
								</form>
							</div>
							<div class="flex w-[76px] flex-none justify-end">
								{#if !done}
									<button
										type="button"
										class="nx-btn nx-btn-ghost nx-btn-sm"
										aria-pressed={isSkipped}
										data-tip={isSkipped ? t('estimate.row.unskipTip') : t('estimate.row.skipTip')}
										onclick={() => skip(i)}
										data-testid="unestimated-skip">{isSkipped ? t('estimate.row.skipped') : t('estimate.row.skip')}{#if isSelected}<Kbd keys={['S']} />{/if}</button
									>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
				{#if estimated.length === rows.length}
					<p class="flex items-center gap-2 text-[12.5px] text-ok" data-testid="unestimated-done"><CheckCheck size={16} strokeWidth={1.75} aria-hidden="true" />{t('estimate.done')}</p>
				{/if}
			{/if}
		</div>
	</div>
	<footer class="flex h-8 flex-none items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3" data-testid="unestimated-shortcuts">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['J', 'K']} /> {t('estimate.footer.move')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['1', String(Math.min(9, presets.length))]} /> {t('estimate.footer.estimate')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['E']} /> {t('estimate.footer.custom')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['S']} /> {t('estimate.footer.skip')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Alt', '1']} /> {t('estimate.footer.goToday')}</span>
	</footer>
</main>
