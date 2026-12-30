<script lang="ts">
	import { Plus, X } from '@lucide/svelte';
	import type { FixedBlock } from '#core/domain/planning/fixed-block';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { dataVersion, notifyDataChanged } from '../data-version.svelte';
	import { formatMinuteOfDay, parseClock } from '../format';
	import { WEEKDAYS, weekdaysLabel } from '../weekdays';
	import { t } from '../i18n';

	const WORKING_DAYS = [0, 1, 2, 3, 4];
	const emptyForm = () => ({ title: '', weekdays: WORKING_DAYS, start: '', end: '' });

	let blocks = $state<readonly FixedBlock[]>([]);
	let form = $state<{ title: string; weekdays: readonly number[]; start: string; end: string }>(emptyForm());
	let error = $state<string | null>(null);

	$effect(() => {
		void dataVersion.value;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const list = await app.value.planning.fixedBlocks.list.execute();
			if (list.isOk()) blocks = list.value;
		})();
	});

	const toggleDay = (day: number) => (form.weekdays = form.weekdays.includes(day) ? form.weekdays.filter((d) => d !== day) : [...form.weekdays, day]);

	async function add(event: SubmitEvent) {
		event.preventDefault();
		const [startMinute, endMinute] = [parseClock(form.start), parseClock(form.end)];
		if (startMinute === null || endMinute === null || startMinute >= endMinute) {
			error = t('settings.blocks.timeInvalid');
			return;
		}
		if (form.weekdays.length === 0) {
			error = t('settings.blocks.daysMissing');
			return;
		}
		const app = await nexus();
		if (app.isErr()) return;
		const added = await app.value.planning.fixedBlocks.add.execute({ title: form.title, weekdays: form.weekdays, startMinute, endMinute });
		error = added.isErr() ? errorMessage(added.error) : null;
		if (added.isErr()) return;
		form = emptyForm();
		notifyDataChanged();
	}

	async function remove(block: FixedBlock) {
		const app = await nexus();
		if (app.isErr()) return;
		const removed = await app.value.planning.fixedBlocks.remove.execute(block.id);
		error = removed.isErr() ? errorMessage(removed.error) : null;
		notifyDataChanged();
	}

	const field = 'nx-field nx-field-sm';
</script>

<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="fixed-blocks-settings">
	<h2 class="text-[13.5px] font-semibold">{t('settings.blocks.title')}</h2>
	<p class="mt-1 text-[12.5px] text-text-2">{t('settings.blocks.help')}</p>
	{#if blocks.length > 0}
		<ul class="mt-3 divide-y divide-border rounded-md border border-border">
			{#each blocks as block (block.id)}
				<li class="flex items-center gap-3 px-3 py-2 text-[13px]" data-testid="fixed-block">
					<span class="num w-[92px] flex-none text-[12px] text-text-2">{formatMinuteOfDay(block.startMinute)}–{formatMinuteOfDay(block.endMinute)}</span>
					<span class="min-w-0 flex-1 truncate" data-testid="fixed-block-title">{block.title}</span>
					<span class="flex-none text-[12px] text-text-3" data-testid="fixed-block-days">{weekdaysLabel(block.weekdays)}</span>
					<button type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label={t('settings.blocks.remove', { title: block.title })} data-tip={t('settings.blocks.remove', { title: block.title })} onclick={() => remove(block)} data-testid="fixed-block-remove"><X size={14} strokeWidth={1.75} /></button>
				</li>
			{/each}
		</ul>
	{/if}
	<form class="mt-3 flex flex-wrap items-center gap-2" onsubmit={add}>
		<input bind:value={form.title} maxlength="80" placeholder={t('settings.blocks.titlePlaceholder')} aria-label={t('settings.blocks.titleLabel')} class="{field} w-[180px]" data-testid="fixed-block-new-title" />
		<div class="inline-flex gap-0.5" role="group" aria-label={t('settings.blocks.days')}>
			{#each WEEKDAYS as day (day.index)}
				{const on = $derived(form.weekdays.includes(day.index))}
				<button
					type="button"
					aria-pressed={on}
					aria-label={day.name}
					data-tip={day.name}
					class="inline-flex size-7 items-center justify-center rounded-md border text-[12px] {on ? 'border-accent/40 bg-accent-bg font-medium text-accent' : 'border-border text-text-3 hover:text-text'}"
					onclick={() => toggleDay(day.index)}
					data-testid="fixed-block-day"
					data-day={day.index}>{day.initial}</button
				>
			{/each}
		</div>
		<input bind:value={form.start} placeholder="09:30" aria-label={t('settings.blocks.from')} class="{field} num w-[64px]" data-testid="fixed-block-new-start" />
		<span class="text-text-3" aria-hidden="true">–</span>
		<input bind:value={form.end} placeholder="09:45" aria-label={t('settings.blocks.to')} class="{field} num w-[64px]" data-testid="fixed-block-new-end" />
		<button type="submit" class="nx-btn nx-btn-secondary" disabled={form.title.trim() === ''} data-tip={t('settings.blocks.addTip')} data-testid="fixed-block-add"><Plus size={13} strokeWidth={2} aria-hidden="true" />{t('settings.blocks.add')}</button>
	</form>
	{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="fixed-block-error">{error}</p>{/if}
</section>
