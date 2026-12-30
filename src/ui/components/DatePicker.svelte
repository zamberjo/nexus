<script lang="ts">
	import { CalendarDays, ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { shiftDate, toLocalDate } from '../format';
	import { WEEKDAYS } from '../weekdays';
	import { locale, t } from '../i18n';

	/**
	 * Custom day picker: ‹ and › change the day and the middle button opens a
	 * month calendar. WebKitGTK barely lets you edit `<input type="date">`, so
	 * it is not used.
	 */
	let {
		value = $bindable(),
		testId,
		label = t('detail.datePicker.day'),
		placeholder = t('detail.datePicker.noDate'),
		clearable = false,
		onpick = null
	}: {
		/** `YYYY-MM-DD` in local time; `null` only if `clearable`. */
		value: string | null;
		testId: string;
		label?: string;
		placeholder?: string;
		/** Offers "Clear" to leave the day empty. */
		clearable?: boolean;
		/** Called on every change (‹ ›, calendar or "Clear"). */
		onpick?: ((value: string | null) => void) | null;
	} = $props();

	let open = $state(false);
	/** First day of the month the calendar shows. */
	let month = $state('');
	let root = $state<HTMLElement | null>(null);

	const today = () => toLocalDate(Date.now());
	const civil = (iso: string) => {
		const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
		return new Date(Date.UTC(y, m - 1, d));
	};

	const shown = $derived.by(() => {
		if (value === null) return placeholder;
		if (value === today()) return t('detail.datePicker.today');
		if (value === shiftDate(today(), -1)) return t('detail.datePicker.yesterday');
		return civil(value).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: value.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric', timeZone: 'UTC' });
	});

	const monthTitle = $derived(month === '' ? '' : civil(month).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }));

	/** Weeks of the month (Monday first), padded with days from the adjacent months. */
	const weeks = $derived.by(() => {
		if (month === '') return [];
		const first = civil(month);
		const offset = (first.getUTCDay() + 6) % 7;
		const start = shiftDate(month, -offset);
		const days = Array.from({ length: 42 }, (_, i) => shiftDate(start, i));
		const rows: string[][] = [];
		for (let i = 0; i < 42; i += 7) rows.push(days.slice(i, i + 7));
		return rows.filter((row, i) => i < 5 || row[0]!.slice(0, 7) === month.slice(0, 7));
	});

	function toggle() {
		open = !open;
		if (open) month = `${(value ?? today()).slice(0, 7)}-01`;
	}

	function set(day: string | null) {
		value = day;
		onpick?.(day);
	}

	function shiftMonth(delta: number) {
		const [y, m] = month.split('-').map(Number) as [number, number];
		const d = new Date(Date.UTC(y, m - 1 + delta, 1));
		month = d.toISOString().slice(0, 10);
	}

	function pick(day: string | null) {
		set(day);
		open = false;
	}

	function onWindowPointer(event: PointerEvent) {
		if (open && root !== null && !root.contains(event.target as Node)) open = false;
	}
</script>

<svelte:window onpointerdown={onWindowPointer} />

<div class="relative inline-flex items-center" bind:this={root} data-testid={testId} data-value={value}>
	<div class="inline-flex h-7 items-center rounded-md border border-border bg-surface text-[12.5px] text-text">
		{#if value !== null}
			<button data-tip={t('detail.datePicker.prevDay')} type="button" class="grid h-full w-6 place-items-center text-text-3 hover:text-text" onclick={() => value !== null && set(shiftDate(value, -1))} aria-label={t('detail.datePicker.prevDay')} data-testid="{testId}-prev"
				><ChevronLeft size={14} aria-hidden="true" /></button
			>
		{/if}
		<button data-tip={t('detail.datePicker.openTip')}
			type="button"
			class="inline-flex h-full min-w-24 items-center justify-center gap-1.5 px-1.5 hover:bg-hover"
			onclick={toggle}
			onkeydown={(e) => {
				if (e.key === 'Escape' && open) {
					e.stopPropagation();
					open = false;
				}
			}}
			aria-label="{label}: {shown}"
			aria-expanded={open}
			data-testid="{testId}-toggle"><CalendarDays size={13} class="text-text-3" aria-hidden="true" /><span class="num {value === null ? 'text-text-3' : ''}">{shown}</span></button
		>
		{#if value !== null}
			<button data-tip={t('detail.datePicker.nextDay')} type="button" class="grid h-full w-6 place-items-center text-text-3 hover:text-text" onclick={() => value !== null && set(shiftDate(value, 1))} aria-label={t('detail.datePicker.nextDay')} data-testid="{testId}-next"
				><ChevronRight size={14} aria-hidden="true" /></button
			>
		{/if}
	</div>
	{#if open}
		<div class="absolute top-8 left-0 z-30 w-[244px] rounded-lg border border-border bg-surface p-2 shadow-2" role="dialog" aria-label={t('detail.datePicker.calendarLabel')} data-testid="{testId}-calendar">
			<div class="mb-1 flex items-center justify-between">
				<button data-tip={t('detail.datePicker.prevMonth')} type="button" class="grid size-6 place-items-center rounded-md text-text-3 hover:bg-hover hover:text-text" onclick={() => shiftMonth(-1)} aria-label={t('detail.datePicker.prevMonth')} data-testid="{testId}-prev-month"
					><ChevronLeft size={14} aria-hidden="true" /></button
				>
				<span class="text-[12.5px] font-medium first-letter:uppercase" data-testid="{testId}-month">{monthTitle}</span>
				<button data-tip={t('detail.datePicker.nextMonth')} type="button" class="grid size-6 place-items-center rounded-md text-text-3 hover:bg-hover hover:text-text" onclick={() => shiftMonth(1)} aria-label={t('detail.datePicker.nextMonth')} data-testid="{testId}-next-month"
					><ChevronRight size={14} aria-hidden="true" /></button
				>
			</div>
			<div class="grid grid-cols-7 text-center text-[10.5px] text-text-3">
				{#each WEEKDAYS as day (day.index)}<span class="py-1">{day.initial}</span>{/each}
			</div>
			{#each weeks as week (week[0])}
				<div class="grid grid-cols-7">
					{#each week as day (day)}
						<button data-tip={civil(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
							type="button"
							class="num m-px h-7 rounded-md text-[12px] {day === value
								? 'bg-accent-solid text-on-accent'
								: day.slice(0, 7) === month.slice(0, 7)
									? 'text-text hover:bg-hover'
									: 'text-text-3 hover:bg-hover'} {day === today() && day !== value ? 'font-semibold text-accent' : ''}"
							onclick={() => pick(day)}
							aria-label={civil(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
							aria-pressed={day === value}
							data-testid="{testId}-day"
							data-date={day}>{Number(day.slice(8))}</button
						>
					{/each}
				</div>
			{/each}
			<div class="mt-1 flex justify-end gap-1">
				{#if clearable && value !== null}
					<button data-tip={t('detail.datePicker.clearTip')} type="button" class="rounded-md px-2 py-1 text-[11.5px] text-text-3 hover:bg-hover hover:text-text" onclick={() => pick(null)} data-testid="{testId}-clear">{t('detail.datePicker.clear')}</button>
				{/if}
				<button data-tip={t('detail.datePicker.pickTodayTip')} type="button" class="rounded-md px-2 py-1 text-[11.5px] text-text-2 hover:bg-hover" onclick={() => pick(today())} data-testid="{testId}-today">{t('detail.datePicker.pickToday')}</button>
			</div>
		</div>
	{/if}
</div>
