<script lang="ts">
	import { formatMinutes, parseDuration } from '../format';
	import { errorMessage } from '../error-message';
	import { preferences, updatePreferences } from '../preferences.svelte';
	import { idle } from '../idle-watch.svelte';
	import { t } from '../i18n';

	// Preferencias de uso en Ajustes: estimaciones de un clic y cronómetro.
	let error = $state<string | null>(null);
	let saved = $state(false);

	const presetsText = $derived(preferences.value.estimatePresetsMinutes.map(formatMinutes).join(', '));

	async function savePresets(text: string) {
		saved = false;
		const parts = text.split(/[,;\s]+/).filter((p) => p !== '');
		const minutes = parts.map(parseDuration);
		const wrong = parts.filter((_, i) => minutes[i] === null);
		if (wrong.length > 0) {
			error = t('settings.preferences.estimate.invalid', wrong);
			return;
		}
		const failure = await updatePreferences({ estimatePresetsMinutes: minutes as number[] });
		error = failure === null ? null : errorMessage(failure);
		saved = failure === null;
	}

	let timerError = $state<string | null>(null);

	async function setIdle(minutes: number | null) {
		const failure = await updatePreferences({ idleAfterMinutes: minutes });
		timerError = failure === null ? null : errorMessage(failure);
	}

	async function setStopOnClose(value: boolean) {
		const failure = await updatePreferences({ stopTimerOnClose: value });
		timerError = failure === null ? null : errorMessage(failure);
	}
</script>

<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="estimate-settings">
	<h2 class="text-[13.5px] font-semibold">{t('settings.preferences.estimate.title')}</h2>
	<p class="mt-1 text-[12.5px] text-text-2">{t('settings.preferences.estimate.helpBefore')}<span class="num">{t('settings.preferences.estimate.helpExample')}</span>{t('settings.preferences.estimate.helpOr')}<span class="num">{t('settings.preferences.estimate.helpExample2')}</span>{t('settings.preferences.estimate.helpAfter')}</p>
	<div class="mt-3 flex items-center gap-2">
		{#key presetsText}
			<input
				class="num h-8 w-72 rounded-md border border-border bg-surface px-2.5 text-[13px] text-text hover:border-border-strong focus:border-accent"
				value={presetsText}
				onchange={(e) => savePresets(e.currentTarget.value)}
				aria-label={t('settings.preferences.estimate.presetsLabel')}
				data-testid="estimate-presets"
			/>
		{/key}
		{#if saved}<span class="text-[12px] text-ok" data-testid="estimate-presets-saved">{t('settings.saved')}</span>{/if}
	</div>
	<div class="mt-2 flex flex-wrap gap-1.5" aria-hidden="true">
		{#each preferences.value.estimatePresetsMinutes as m (m)}<span class="num rounded-full border border-border px-2.5 py-0.5 text-[12px] text-text-2" data-testid="estimate-preset-chip">{formatMinutes(m)}</span>{/each}
	</div>
	{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="estimate-presets-error">{error}</p>{/if}
</section>

<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="timer-settings">
	<h2 class="text-[13.5px] font-semibold">{t('settings.preferences.timer.title')}</h2>
	<label class="mt-3 flex items-start gap-2.5 text-[13px]">
		<input
			type="checkbox"
			class="mt-0.5 size-4 accent-accent-solid"
			checked={preferences.value.stopTimerOnClose}
			onchange={(e) => setStopOnClose(e.currentTarget.checked)}
			data-testid="pref-stop-on-close"
		/>
		<span>
			{t('settings.preferences.timer.stopOnClose')}
			<span class="block text-[12px] text-text-3">{t('settings.preferences.timer.stopOnCloseHelp')}</span>
		</span>
	</label>
	<div class="mt-3 flex items-start gap-2.5 text-[13px]">
		<input
			id="pref-idle-enabled"
			type="checkbox"
			class="mt-0.5 size-4 accent-accent-solid"
			checked={preferences.value.idleAfterMinutes !== null}
			onchange={(e) => setIdle(e.currentTarget.checked ? 10 : null)}
			data-testid="pref-idle-enabled"
		/>
		<div>
			<label for="pref-idle-enabled">{t('settings.preferences.timer.idle')}</label>
			{#if preferences.value.idleAfterMinutes !== null}
				<span class="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-text-2">
					{t('settings.preferences.timer.idleFrom')}
					{#key preferences.value.idleAfterMinutes}
						<input
							type="number"
							min="1"
							max="240"
							class="num h-7 w-16 rounded-md border border-border bg-surface px-2 text-right text-text"
							value={preferences.value.idleAfterMinutes}
							onchange={(e) => {
								const n = Number(e.currentTarget.value);
								if (e.currentTarget.value !== '' && Number.isInteger(n)) void setIdle(n);
							}}
							aria-label={t('settings.preferences.timer.idleMinutesLabel')}
							data-testid="pref-idle-minutes"
						/>
					{/key}
					{t('settings.preferences.timer.idleMinutes')}
				</span>
			{/if}
			<span class="block text-[12px] text-text-3">{t('settings.preferences.timer.idleHelp')}</span>
			{#if idle.available === false}
				<span class="mt-1 block text-[12px] text-warn" data-testid="pref-idle-unavailable">{t('settings.preferences.timer.idleUnavailable')}</span>
			{/if}
		</div>
	</div>
	{#if timerError !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="timer-settings-error">{timerError}</p>{/if}
</section>
