<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { ChevronLeft, ChevronRight, Pause, Search, TriangleAlert, X } from '@lucide/svelte';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { PlannedDay, PlanRange } from '#core/application/planning/plan-range';
	import type { ProjectIteration } from '#core/application/ports/project-iterations';
	import { nexus } from '#ui/nexus';
	import { errorMessage } from '#ui/error-message';
	import { dataVersion } from '#ui/data-version.svelte';
	import { formatLongDate, formatMinutes, toLocalDate } from '#ui/format';
	import { sprintPeriodAt, stepPeriod, weekPeriod, weekRows, type PlanPeriod } from '#ui/plan-period';
	import { dragSource, dropZone } from '#ui/pointer-drag';
	import { actionFor } from '#ui/shortcuts';
	import { openTask, taskHref } from '#ui/drawer';
	import { completeTask, planOn, reopenTask, toggleTaskTimer, unplan } from '#ui/task-actions';
	import { timer } from '#ui/timer.svelte';
	import Kbd from '#ui/components/Kbd.svelte';
	import { t } from '#ui/i18n';

	/**
	 * The daily plans of a week or a sprint side by side. Tasks are dragged
	 * between days, or from the list of open tasks with no day in the period.
	 * `?kind=sprint` and `?day=YYYY-MM-DD` pick the period.
	 */
	let range = $state<PlanRange | null>(null);
	/** `null` until they are read: the sprint view can't be resolved before. */
	let sprints = $state<readonly ProjectIteration[] | null>(null);
	let error = $state<string | null>(null);
	let query = $state('');
	let onlySprint = $state(true);
	let today = $state(toLocalDate(Date.now()));
	/** Card to focus once it is drawn in its new day. */
	let focusAfterMove: string | null = null;
	let searchInput = $state<HTMLInputElement | null>(null);

	const TODAY_REFRESH_MS = 60_000;
	$effect(() => {
		const handle = setInterval(() => (today = toLocalDate(Date.now())), TODAY_REFRESH_MS);
		return () => clearInterval(handle);
	});

	const day = $derived(page.url.searchParams.get('day') ?? today);
	const period = $derived.by<PlanPeriod | null>(() => {
		if (page.url.searchParams.get('kind') !== 'sprint') return weekPeriod(day);
		return sprints === null ? null : (sprintPeriodAt(sprints, day) ?? weekPeriod(day));
	});
	const rows = $derived(range === null ? [] : weekRows(range.days));
	const totals = $derived({
		planned: formatMinutes(range?.days.reduce((sum, d) => sum + d.usage.planned.minutes, 0) ?? 0),
		capacity: formatMinutes(range?.days.reduce((sum, d) => sum + d.usage.capacity.minutes, 0) ?? 0)
	});

	const inSprint = (task: Task, sprint: ProjectIteration) => task.details.fields.some((f) => f.name === sprint.fieldName && f.value === sprint.title);
	const sprint = $derived(period?.kind === 'sprint' ? period.sprint : null);
	const unplanned = $derived.by(() => {
		const all = range?.unplanned ?? [];
		return sprint !== null && onlySprint ? all.filter((task) => inSprint(task, sprint)) : all;
	});
	const matching = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return q === '' ? unplanned : unplanned.filter((task) => `${task.title.value} ${task.github?.issue.toString() ?? ''}`.toLowerCase().includes(q));
	});

	$effect(() => {
		void dataVersion.value;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			sprints = (await app.value.planning.sprints.execute()).unwrapOr([]);
		})();
	});

	async function load(from: string, to: string) {
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.planning.range.execute(from, to);
		// Another period was chosen meanwhile.
		if (period?.from !== from || period.to !== to) return;
		error = result.isErr() ? errorMessage(result.error) : null;
		if (result.isErr()) return;
		range = result.value;
		if (focusAfterMove !== null) {
			await tick();
			cardOf(focusAfterMove)?.focus();
			focusAfterMove = null;
		}
	}

	$effect(() => {
		void dataVersion.value;
		if (period !== null) void load(period.from, period.to);
	});

	const cardOf = (taskId: string) => document.querySelector<HTMLElement>(`[data-testid="week-card"][data-task-id="${CSS.escape(taskId)}"]`);

	function show(kind: PlanPeriod['kind'], of: string | null) {
		const params = new URLSearchParams();
		if (kind === 'sprint') params.set('kind', 'sprint');
		if (of !== null) params.set('day', of);
		const search = params.toString();
		void goto(`/week${search === '' ? '' : `?${search}`}`, { replace: true });
	}

	function step(offset: -1 | 1) {
		const next = period === null ? null : stepPeriod(period, offset, sprints ?? []);
		if (next !== null) show(next.kind, next.from);
	}
	const canStep = (offset: -1 | 1) => period !== null && stepPeriod(period, offset, sprints ?? []) !== null;

	async function act(action: () => Promise<AppError | null>) {
		const failure = await action();
		error = failure === null ? null : errorMessage(failure);
	}

	const dayName = (iso: string) => formatLongDate(iso);
	const planTo = (task: Task, from: string | null, to: string) => {
		focusAfterMove = task.id.value;
		return act(() => planOn(task.id.value, from, to, t(from === null ? 'week.planned' : 'week.moved', { title: task.title.value, day: dayName(to) })));
	};

	/** What is dragged says which day it leaves: the same task can be planned on several. */
	const dragId = (task: Task, from: string | null) => `${from ?? ''} ${task.id.value}`;
	function drop(id: string, to: string) {
		const separator = id.indexOf(' ');
		const from = id.slice(0, separator) === '' ? null : id.slice(0, separator);
		const taskId = id.slice(separator + 1);
		const task = [...(range?.days.flatMap((d) => d.tasks) ?? []), ...(range?.unplanned ?? [])].find((x) => x.id.value === taskId);
		if (task !== undefined) void planTo(task, from, to);
	}

	const remove = (task: Task, from: string) => act(() => unplan(task.id.value, from, range?.days.find((d) => d.date.iso === from)?.tasks.findIndex((x) => x.id.equals(task.id)) ?? null));

	/** The day `weekday` (0 is Monday) of the row the card is in; for a task without a day, of today's row or the first. */
	function dayInRow(from: string | null, weekday: number): PlannedDay | null {
		const reference = from ?? today;
		const row = rows.find((r) => r.some((d) => d?.date.iso === reference)) ?? rows[0];
		return row?.[weekday] ?? null;
	}

	function onCardKeydown(event: KeyboardEvent, task: Task, from: string | null) {
		const neighbour = (offset: number) => {
			const days = range?.days ?? [];
			const target = days[days.findIndex((d) => d.date.iso === from) + offset];
			if (from !== null && target !== undefined) void planTo(task, from, target.date.iso);
		};
		const toWeekday = (weekday: number) => {
			const target = dayInRow(from, weekday);
			if (target !== null) void planTo(task, from, target.date.iso);
		};
		const action = actionFor<() => void>(
			{
				'alt+arrowleft': () => neighbour(-1),
				'alt+arrowright': () => neighbour(1),
				...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((weekday) => [String(weekday + 1), () => toWeekday(weekday)])),
				p: () => {
					if (from !== null) void remove(task, from);
				},
				enter: () => void openTask(task.id.value),
				'ctrl+enter': () => void act(() => toggleTaskTimer(task.id.value)),
				x: () => void act(() => (task.isCompleted ? reopenTask(task.id.value) : completeTask(task.id.value, task.title.value)))
			},
			event
		);
		if (action === null) return;
		// Enter on a control inside the card already does its own thing.
		if (event.key === 'Enter' && !event.ctrlKey && event.target !== event.currentTarget) return;
		event.preventDefault();
		event.stopPropagation();
		action();
	}

	function focusCard(offset: number) {
		const cards = [...document.querySelectorAll<HTMLElement>('[data-testid="week-card"]')];
		const index = cards.findIndex((c) => c === document.activeElement);
		cards[index === -1 ? 0 : Math.min(Math.max(index + offset, 0), cards.length - 1)]?.focus();
	}

	const SHORTCUTS: Record<string, () => void> = {
		arrowleft: () => step(-1),
		arrowright: () => step(1),
		h: () => show(period?.kind ?? 'week', null),
		w: () => show('week', page.url.searchParams.get('day')),
		s: () => {
			if ((sprints ?? []).length > 0) show('sprint', page.url.searchParams.get('day'));
		},
		j: () => focusCard(1),
		arrowdown: () => focusCard(1),
		k: () => focusCard(-1),
		arrowup: () => focusCard(-1),
		'/': () => searchInput?.focus()
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	const weekdayName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-ES', { weekday: 'short', timeZone: 'UTC' });
	const segment = (active: boolean) =>
		`inline-flex h-[22px] items-center gap-1.5 rounded-md border px-2 text-[12.5px] disabled:opacity-50 ${active ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}`;
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet card(task: Task, from: string | null)}
	{@const running = timer.running?.taskId === task.id.value}
	<li
		class="group relative flex flex-col gap-1 rounded-md border bg-elevated px-2 py-1.5 outline-none hover:shadow-1 focus:border-accent focus:shadow-[0_0_0_1px_var(--nx-accent-solid)] {running ? 'border-ok/50' : 'border-border'} {task.isCompleted ? 'opacity-60' : ''}"
		tabindex="0"
		role="option"
		aria-selected="false"
		use:dragSource={{ id: dragId(task, from) }}
		onkeydown={(e) => onCardKeydown(e, task, from)}
		data-testid="week-card"
		data-task-id={task.id.value}
		data-day={from ?? ''}
	>
		<a href={taskHref(task.id.value)} class="line-clamp-2 text-[12.5px] leading-[17px] hover:underline {task.isCompleted ? 'line-through' : ''}" data-tip={t('week.openTip', { title: task.title.value })} data-testid="week-card-title">{task.title.value}</a>
		<span class="flex min-w-0 items-center gap-1.5 text-[11px] text-text-3">
			{#if running}<Pause size={11} strokeWidth={2} class="flex-none text-ok" aria-hidden="true" />{/if}
			<span class="num min-w-0 flex-1 truncate">{task.github === null ? '' : `#${task.github.issue.number.value}`}</span>
			<span class="num flex-none {task.estimate === null ? 'text-warn' : ''}">{task.estimate === null ? '—' : formatMinutes(task.estimate.minutes)}</span>
		</span>
		{#if from !== null}
			<button
				type="button"
				class="absolute top-1 right-1 hidden size-5 items-center justify-center rounded-sm bg-elevated text-text-3 group-hover:inline-flex group-focus-within:inline-flex hover:bg-hover hover:text-err"
				aria-label={t('week.remove')}
				data-tip={t('week.removeTip')}
				onclick={() => remove(task, from)}
				data-testid="week-card-remove"><X size={12} strokeWidth={2} /></button
			>
		{/if}
	</li>
{/snippet}

{#snippet dayColumn(d: PlannedDay)}
	{@const isToday = d.date.iso === today}
	{@const used = d.usage.capacity.minutes === 0 ? 0 : Math.min(100, (d.usage.planned.minutes / d.usage.capacity.minutes) * 100)}
	<section
		class="flex min-h-[140px] min-w-0 flex-col rounded-lg border bg-bg data-[drop-over=true]:border-accent data-[drop-over=true]:bg-accent-bg {isToday ? 'border-accent/50' : 'border-border'}"
		aria-label={dayName(d.date.iso)}
		use:dropZone={{ onDrop: (id) => drop(id, d.date.iso), accepts: (id) => !id.startsWith(`${d.date.iso} `) }}
		data-testid="week-day"
		data-date={d.date.iso}
		data-today={isToday}
	>
		<header class="flex flex-col gap-1.5 px-2 pt-2 pb-1.5">
			<div class="flex items-baseline gap-1.5">
				<h2 class="text-[12.5px] {isToday ? 'font-semibold text-accent' : 'font-medium'}">{weekdayName(d.date.iso)} <span class="num">{Number(d.date.iso.slice(8))}</span></h2>
				<span class="flex-1"></span>
				{#if d.usage.unestimatedCount > 0}<span class="inline-flex flex-none text-warn" data-tip={t('week.unestimatedTip', d.usage.unestimatedCount)} data-testid="week-unestimated"><TriangleAlert size={12} strokeWidth={1.75} /></span>{/if}
			</div>
			<span
				class="num text-[11px] {d.usage.isOverloaded ? 'font-semibold text-err' : 'text-text-3'}"
				data-tip={d.usage.isOverloaded ? t('week.dayOverTip', { over: formatMinutes(d.usage.overload.minutes) }) : t('week.dayLoadTip')}
				data-testid="week-load"
				data-overloaded={d.usage.isOverloaded}>{t('week.dayLoad', { planned: formatMinutes(d.usage.planned.minutes), capacity: formatMinutes(d.usage.capacity.minutes) })}</span
			>
			<span class="h-1 overflow-hidden rounded-full bg-hover" aria-hidden="true"><span class="block h-full rounded-full {d.usage.isOverloaded ? 'bg-err' : 'bg-accent-solid'}" style="width: {used}%"></span></span>
		</header>
		<ul class="flex flex-1 flex-col gap-1.5 px-1.5 pb-1.5" role="listbox" aria-label={dayName(d.date.iso)}>
			{#each d.tasks as task (task.id.value)}{@render card(task, d.date.iso)}{/each}
		</ul>
	</section>
{/snippet}

<main class="relative flex h-full flex-col" data-testid="week">
	<header class="flex flex-none flex-wrap items-center gap-3 border-b border-border px-5 py-3">
		<div class="flex min-w-0 flex-1 flex-col gap-0.5">
			<h1 class="truncate text-xl font-semibold tracking-[-0.015em]" data-testid="week-title">{sprint?.title ?? t('week.title')}</h1>
			<p class="text-xs text-text-3">
				{#if period !== null}<span data-testid="week-range" data-from={period.from} data-to={period.to}>{t('week.range', { from: shortDate(period.from), to: shortDate(period.to) })}</span>{/if}
				{#if range !== null}<span data-testid="week-total">· {t('week.total', totals)}</span>{/if}
			</p>
		</div>
		<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="radiogroup" aria-label={t('week.kinds')}>
			<button type="button" role="radio" aria-checked={period?.kind === 'week'} class={segment(period?.kind === 'week')} data-tip={t('week.weekTip')} onclick={() => show('week', page.url.searchParams.get('day'))} data-testid="week-kind-week">{t('week.week')} <Kbd keys={['W']} /></button>
			<button
				type="button"
				role="radio"
				aria-checked={period?.kind === 'sprint'}
				class={segment(period?.kind === 'sprint')}
				disabled={sprints === null || sprints.length === 0}
				data-tip={sprints !== null && sprints.length === 0 ? t('week.sprintNoneTip') : t('week.sprintTip')}
				onclick={() => show('sprint', page.url.searchParams.get('day'))}
				data-testid="week-kind-sprint">{t('week.sprint')} <Kbd keys={['S']} /></button
			>
		</div>
		<div class="flex items-center gap-1">
			<button type="button" class="nx-icon-btn border border-border-strong" aria-label={t('week.prev')} data-tip={t('week.prevTip')} disabled={!canStep(-1)} onclick={() => step(-1)} data-testid="week-prev"><ChevronLeft size={15} strokeWidth={1.75} /></button>
			<button type="button" class="nx-btn nx-btn-secondary" data-tip={t('week.todayTip')} onclick={() => show(period?.kind ?? 'week', null)} data-testid="week-today">{t('week.today')} <Kbd keys={['H']} /></button>
			<button type="button" class="nx-icon-btn border border-border-strong" aria-label={t('week.next')} data-tip={t('week.nextTip')} disabled={!canStep(1)} onclick={() => step(1)} data-testid="week-next"><ChevronRight size={15} strokeWidth={1.75} /></button>
		</div>
	</header>

	{#if error !== null}<p class="mx-5 mt-3 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="week-error">{error}</p>{/if}

	{#if range === null}
		<div class="grid flex-1 grid-cols-7 gap-2 p-4 pb-12" data-testid="week-loading">{#each [0, 1, 2, 3, 4, 5, 6] as i (i)}<span class="nx-skeleton h-40 rounded-lg"></span>{/each}</div>
	{:else}
		<div class="flex min-h-0 flex-1 pb-[34px]">
			<div class="flex min-w-0 flex-1 flex-col gap-2 overflow-auto p-4">
				{#each rows as row, i (i)}
					<div class="grid min-w-[700px] flex-1 grid-cols-7 gap-2" data-testid="week-row">
						{#each row as d, weekday (weekday)}{#if d === null}<span></span>{:else}{@render dayColumn(d)}{/if}{/each}
					</div>
				{/each}
			</div>
			<aside class="flex w-[232px] flex-none flex-col border-l border-border" data-testid="week-unplanned">
				<div class="flex flex-col gap-2 border-b border-border px-3 py-3">
					<h2 class="flex items-baseline gap-2 text-[13px] font-semibold">{t('week.unplanned')} <span class="num text-[11px] font-normal text-text-3" data-tip={t('week.unplannedCount', { count: unplanned.length })} data-testid="week-unplanned-count">{unplanned.length}</span></h2>
					<label class="flex h-7 items-center gap-1.5 rounded-md border border-control bg-surface px-2 text-text-3 focus-within:border-accent">
						<Search size={13} strokeWidth={1.75} aria-hidden="true" />
						<input bind:this={searchInput} bind:value={query} class="min-w-0 flex-1 bg-transparent text-[12.5px] text-text outline-none placeholder:text-text-3" placeholder={t('week.searchPlaceholder')} aria-label={t('week.searchAria')} data-testid="week-search" />
						<Kbd keys={['/']} />
					</label>
					{#if sprint !== null}
						<label class="flex items-center gap-2 text-[12px] text-text-2"><input type="checkbox" bind:checked={onlySprint} data-testid="week-only-sprint" />{t('week.onlySprint', { sprint: sprint.title })}</label>
					{/if}
				</div>
				<ul class="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2" role="listbox" aria-label={t('week.unplanned')}>
					{#each matching as task (task.id.value)}{@render card(task, null)}{:else}<li class="px-1 py-2 text-[12px] text-text-3" data-testid="week-unplanned-empty">{query.trim() === '' ? t('week.unplannedEmpty') : t('week.unplannedNoMatch')}</li>{/each}
				</ul>
			</aside>
		</div>
	{/if}

	<footer class="absolute inset-x-0 bottom-0 flex h-[34px] items-center gap-4 border-t border-border bg-surface px-5 text-xs whitespace-nowrap text-text-3">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Alt', '←', '→']} /> {t('week.hints.move')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['1', '7']} /> {t('week.hints.weekday')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['P']} /> {t('week.hints.remove')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['↵']} /> {t('week.hints.open')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Ctrl', '↵']} /> {t('week.hints.timer')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['←', '→']} /> {t('week.hints.period')}</span>
	</footer>
</main>
