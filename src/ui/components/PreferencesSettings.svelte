<script lang="ts">
	import { formatMinutes, parseDuration } from '../format';
	import { errorMessage } from '../error-message';
	import { preferences, updatePreferences } from '../preferences.svelte';
	import { idle } from '../idle-watch.svelte';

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
			error = `No se entiende «${wrong.join('», «')}». Usa horas o minutos: 1h, 90m, 1h30.`;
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
	<h2 class="text-[13.5px] font-semibold">Estimación</h2>
	<p class="mt-1 text-[12.5px] text-text-2">Las estimaciones que se eligen con un clic en las tareas y en la paleta. Separa con comas: <span class="num">1h, 2h, 4h</span> o <span class="num">90m</span>.</p>
	<div class="mt-3 flex items-center gap-2">
		{#key presetsText}
			<input
				class="num h-8 w-72 rounded-md border border-border bg-surface px-2.5 text-[13px] text-text hover:border-border-strong focus:border-accent"
				value={presetsText}
				onchange={(e) => savePresets(e.currentTarget.value)}
				aria-label="Estimaciones de un clic"
				data-testid="estimate-presets"
			/>
		{/key}
		{#if saved}<span class="text-[12px] text-ok" data-testid="estimate-presets-saved">Guardado</span>{/if}
	</div>
	<div class="mt-2 flex flex-wrap gap-1.5" aria-hidden="true">
		{#each preferences.value.estimatePresetsMinutes as m (m)}<span class="num rounded-full border border-border px-2.5 py-0.5 text-[12px] text-text-2" data-testid="estimate-preset-chip">{formatMinutes(m)}</span>{/each}
	</div>
	{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="estimate-presets-error">{error}</p>{/if}
</section>

<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="timer-settings">
	<h2 class="text-[13.5px] font-semibold">Cronómetro</h2>
	<label class="mt-3 flex items-start gap-2.5 text-[13px]">
		<input
			type="checkbox"
			class="mt-0.5 size-4 accent-accent-solid"
			checked={preferences.value.stopTimerOnClose}
			onchange={(e) => setStopOnClose(e.currentTarget.checked)}
			data-testid="pref-stop-on-close"
		/>
		<span>
			Parar el cronómetro al salir de Nexus
			<span class="block text-[12px] text-text-3"
				>Con el icono en la bandeja del sistema, cerrar la ventana solo la esconde: se sale con «Salir» en su menú. Si lo desactivas, el tiempo sigue contando
				con la app cerrada hasta que lo pares.</span
			>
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
			<label for="pref-idle-enabled">Al volver tras un rato sin ratón ni teclado, preguntar qué hacía</label>
			{#if preferences.value.idleAfterMinutes !== null}
				<span class="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-text-2">
					a partir de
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
							aria-label="Minutos sin actividad"
							data-testid="pref-idle-minutes"
						/>
					{/key}
					minutos
				</span>
			{/if}
			<span class="block text-[12px] text-text-3">Puedes dejarlo en el cronómetro, descontarlo como descanso o imputarlo a otra tarea.</span>
			{#if idle.available === false}
				<span class="mt-1 block text-[12px] text-warn" data-testid="pref-idle-unavailable">Este escritorio no informa de la inactividad (se lee de GNOME o del ScreenSaver de freedesktop): no se preguntará.</span>
			{/if}
		</div>
	</div>
	{#if timerError !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="timer-settings-error">{timerError}</p>{/if}
</section>
