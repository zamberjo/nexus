<script lang="ts">
	import { Focus, Play, Square, X } from '@lucide/svelte';
	import { deepWork, finishDeepWork, leaveDeepWork, SESSION_MINUTES, startDeepWork } from '../deep-work.svelte';
	import { errorMessage } from '../error-message';
	import { rememberFocus } from '../focus-return';
	import { pauseTimer } from '../timer.svelte';
	import Kbd from './Kbd.svelte';
	import { t } from '../i18n';

	const TICK_MS = 250;
	let panel = $state<HTMLElement | null>(null);
	let now = $state(Date.now());
	let error = $state<string | null>(null);
	const open = $derived(deepWork.task !== null);
	const phase = $derived(deepWork.phase);
	const secondsLeft = $derived(phase.name === 'working' ? Math.max(0, Math.ceil((phase.endsAtEpochMs - now) / 1000)) : 0);
	const elapsed = $derived(phase.name === 'working' ? 100 - (secondsLeft / (phase.minutes * 60)) * 100 : 100);
	const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

	$effect(() => {
		if (!open) return;
		error = null;
		const restoreFocus = rememberFocus(() => panel);
		panel?.focus();
		return restoreFocus;
	});

	$effect(() => {
		if (phase.name !== 'working') return;
		const { endsAtEpochMs } = phase;
		const handle = setInterval(() => {
			now = Date.now();
			if (now >= endsAtEpochMs) void finishDeepWork();
		}, TICK_MS);
		now = Date.now();
		return () => clearInterval(handle);
	});

	async function start(minutes: number) {
		const failure = await startDeepWork(minutes);
		error = failure === null ? null : errorMessage(failure);
	}

	async function stop() {
		await leaveDeepWork();
		await pauseTimer();
	}

	/** Runs before every other shortcut: the screens underneath must not react. */
	function onKeydown(event: KeyboardEvent) {
		if (!open) return;
		event.stopImmediatePropagation();
		const minutes = phase.name === 'working' ? undefined : SESSION_MINUTES[Number(event.key) - 1];
		if (event.key !== 'Escape' && minutes === undefined) return;
		event.preventDefault();
		if (minutes !== undefined) void start(minutes);
		else if (phase.name !== 'working') void leaveDeepWork();
	}
</script>

<svelte:window onkeydowncapture={onKeydown} />

{#if deepWork.task !== null}
	<div
		bind:this={panel}
		class="nx-scrim-in fixed inset-0 z-[55] flex flex-col items-center justify-center gap-6 bg-bg px-10 text-center outline-none"
		role="dialog"
		aria-modal="true"
		aria-labelledby="deep-work-title"
		tabindex="-1"
		data-testid="deep-work"
		data-phase={phase.name}
	>
		<span class="inline-flex items-center gap-2 text-[12.5px] font-medium text-text-3"><Focus size={15} strokeWidth={1.75} aria-hidden="true" />{t('deepWork.name')}</span>
		<div class="flex max-w-[640px] flex-col gap-1.5">
			<h2 id="deep-work-title" class="text-2xl font-semibold tracking-[-0.015em]" data-testid="deep-work-title">{deepWork.task.title}</h2>
			{#if deepWork.task.reference !== ''}<p class="num text-[12.5px] text-text-3">{deepWork.task.reference}</p>{/if}
		</div>

		{#if phase.name === 'working'}
			<p class="num text-[72px] leading-none font-semibold tracking-[-0.03em]" role="timer" data-testid="deep-work-clock">{clock(secondsLeft)}</p>
			<div class="h-1.5 w-[320px] overflow-hidden rounded-full bg-hover" aria-hidden="true"><div class="h-full rounded-full bg-accent-solid" style:width={`${elapsed}%`}></div></div>
			<button type="button" class="nx-btn nx-btn-secondary" data-tip={t('deepWork.stopTip')} onclick={() => leaveDeepWork()} data-testid="deep-work-stop"><Square size={13} strokeWidth={2} aria-hidden="true" />{t('deepWork.stop')}</button>
		{:else}
			<p class="max-w-[440px] text-[13px] text-text-2">{phase.name === 'finished' ? t('deepWork.finished', { minutes: phase.minutes }) : t('deepWork.intro')}</p>
			<div class="flex flex-wrap items-center justify-center gap-2">
				{#each SESSION_MINUTES as minutes, i (minutes)}
					<button type="button" class="nx-btn nx-btn-secondary" data-tip={t('deepWork.startTip', { minutes })} onclick={() => start(minutes)} data-testid="deep-work-start" data-minutes={minutes}
						><Play size={13} strokeWidth={2} aria-hidden="true" />{t('deepWork.minutes', { minutes })} <Kbd keys={[String(i + 1)]} /></button
					>
				{/each}
			</div>
			<div class="flex gap-2">
				{#if phase.name === 'finished'}
					<button type="button" class="nx-btn nx-btn-ghost" data-tip={t('deepWork.pauseTip')} onclick={stop} data-testid="deep-work-pause"><Square size={13} strokeWidth={2} aria-hidden="true" />{t('deepWork.pause')}</button>
				{/if}
				<button type="button" class="nx-btn nx-btn-ghost" data-tip={t('deepWork.leaveTip')} onclick={() => leaveDeepWork()} data-testid="deep-work-leave"><X size={14} strokeWidth={1.75} aria-hidden="true" />{t('deepWork.leave')} <Kbd keys={['Esc']} /></button>
			</div>
		{/if}
		{#if error !== null}<p class="text-[12.5px] text-err" role="alert">{error}</p>{/if}
	</div>
{/if}
