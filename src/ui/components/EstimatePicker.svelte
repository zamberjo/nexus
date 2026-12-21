<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { formatMinutes } from '../format';
	import { preferences } from '../preferences.svelte';
	import { t } from '../i18n';

	/**
	 * Estimación con un clic: píldoras con las estimaciones de Ajustes, horas y
	 * minutos a mano para lo demás, y «Sin estimar». Sustituye al campo de
	 * minutos, que obligaba a hacer la cuenta (6h = 360).
	 */
	let {
		value,
		testId,
		compact = false,
		emphasis = false,
		onpick
	}: {
		/** Minutos; `null` = sin estimar. */
		value: number | null;
		testId: string;
		/** Para las filas: botón pequeño alineado a la derecha. */
		compact?: boolean;
		/** Densidad cómoda: la cifra en grande (14/600) y «sin estimar» en aviso. */
		emphasis?: boolean;
		onpick: (minutes: number | null) => void;
	} = $props();

	let open = $state(false);
	let hours = $state('');
	let minutes = $state('');
	let root = $state<HTMLElement | null>(null);

	const custom = $derived.by(() => {
		const h = hours.trim() === '' ? 0 : Number(hours);
		const m = minutes.trim() === '' ? 0 : Number(minutes);
		if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || m > 59) return null;
		const total = h * 60 + m;
		return total > 0 && total <= 24 * 60 ? total : null;
	});

	export function toggle() {
		open = !open;
		if (open) {
			hours = value === null ? '' : String(Math.floor(value / 60));
			minutes = value === null ? '' : String(value % 60);
			// El foco va a la píldora elegida (o a la primera) para seguir con el teclado.
			queueMicrotask(() => root?.querySelector<HTMLElement>('[data-selected="true"], [data-preset]')?.focus());
		}
	}

	function pick(next: number | null) {
		open = false;
		if (next !== value) onpick(next);
	}

	function onWindowPointer(event: PointerEvent) {
		if (open && root !== null && !root.contains(event.target as Node)) open = false;
	}
</script>

<svelte:window onpointerdown={onWindowPointer} />

<div
	class="relative inline-flex {compact ? 'justify-end' : ''}"
	bind:this={root}
	onkeydown={(e) => {
		if (e.key === 'Escape' && open) {
			e.stopPropagation();
			open = false;
		}
	}}
	role="presentation"
>
	<button
		type="button"
		class="num inline-flex h-6 items-center rounded-md border px-1.5 {emphasis
			? value === null
				? 'border-transparent font-sans text-[13px] font-semibold text-warn'
				: 'border-transparent text-[14px] font-semibold tracking-[-0.01em] text-text'
			: value === null
				? 'border-dashed border-warn font-sans text-[11px] font-medium text-warn'
				: 'border-transparent text-[12.5px] font-medium text-text'} hover:border-border-strong hover:text-text {compact || emphasis ? '' : 'h-7 px-2 text-[12.5px]'}"
		onclick={toggle}
		aria-haspopup="dialog"
		aria-expanded={open}
		aria-label={t('detail.estimatePicker.label', { value: value === null ? t('common.unestimated') : formatMinutes(value) })}
		data-tip={t('detail.estimatePicker.tip')}
		data-testid={testId}
		data-minutes={value ?? ''}>{value === null ? t('common.unestimated') : formatMinutes(value)}</button
	>
	{#if open}
		<div class="absolute top-7 right-0 z-30 w-[236px] rounded-lg border border-border bg-surface p-2.5 text-left shadow-2" role="dialog" aria-label={t('detail.estimatePicker.popoverLabel')} data-testid="{testId}-popover">
			<div class="flex flex-wrap gap-1.5">
				{#each preferences.value.estimatePresetsMinutes as preset (preset)}
					<button data-tip={t('detail.estimatePicker.presetTip', { duration: formatMinutes(preset) })}
						type="button"
						class="num inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12.5px] {preset === value
							? 'border-accent bg-accent-bg text-accent'
							: 'border-border text-text-2 hover:border-border-strong hover:text-text'}"
						onclick={() => pick(preset)}
						data-testid="{testId}-preset"
						data-preset={preset}
						data-selected={preset === value}
						>{#if preset === value}<Check size={12} strokeWidth={2.25} aria-hidden="true" />{/if}{formatMinutes(preset)}</button
					>
				{/each}
			</div>
			<form
				class="mt-2.5 flex items-center gap-1.5 border-t border-border pt-2.5 text-[12px] text-text-3"
				onsubmit={(e) => {
					e.preventDefault();
					if (custom !== null) pick(custom);
				}}
			>
				<input class="num h-7 w-11 rounded-md border border-border bg-surface px-1.5 text-right text-text" inputmode="numeric" bind:value={hours} aria-label={t('detail.estimatePicker.hours')} data-testid="{testId}-hours" />
				<span>{t('detail.estimatePicker.hoursUnit')}</span>
				<input class="num h-7 w-11 rounded-md border border-border bg-surface px-1.5 text-right text-text" inputmode="numeric" bind:value={minutes} aria-label={t('detail.estimatePicker.minutes')} data-testid="{testId}-minutes" />
				<span>{t('detail.estimatePicker.minutesUnit')}</span>
				<button data-tip={t('detail.estimatePicker.applyTip')} type="submit" class="ml-auto nx-btn nx-btn-primary justify-center" disabled={custom === null} data-testid="{testId}-apply">{t('detail.estimatePicker.apply')}</button>
			</form>
			<button data-tip={t('detail.estimatePicker.clearTip')} type="button" class="mt-2 w-full rounded-md px-2 py-1 text-left text-[12px] text-text-3 hover:bg-hover hover:text-text" onclick={() => pick(null)} data-testid="{testId}-clear">{t('detail.estimatePicker.clear')}</button>
		</div>
	{/if}
</div>
