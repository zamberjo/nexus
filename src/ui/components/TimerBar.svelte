<script lang="ts">
	import { onMount } from 'svelte';
	import { Pause, Play } from '@lucide/svelte';
	import type { AppError } from '#core/shared/errors';
	import { formatClock } from '../format';
	import { taskHref } from '../drawer';
	import { errorMessage } from '../error-message';
	import { page } from '$app/state';
	import { focusedTaskId, pauseTimer, refreshTimer, startFocusedOrResume, timer } from '../timer.svelte';
	import { dataVersion } from '../data-version.svelte';

	// Cronómetro activo, siempre a la vista. Ctrl+. hace lo mismo que el botón.
	let now = $state(Date.now());
	let error = $state<string | null>(null);

	onMount(() => {
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(tick);
	});

	// Al cambiar datos (p. ej. cronómetro arrancado desde una fila) se relee.
	$effect(() => {
		void dataVersion.value;
		void refreshTimer();
	});

	// Se vuelve a calcular al navegar (abrir o cerrar el detalle de una tarea).
	const focused = $derived((void page.url.href, focusedTaskId()));

	async function act(action: () => Promise<AppError | null>) {
		const failure = await action();
		error = failure === null ? null : errorMessage(failure);
	}
</script>

<div class="flex flex-none items-center gap-2" data-testid="timer-bar">
	{#if timer.running !== null}
		<div class="flex h-7 items-center gap-2 rounded-full bg-ok-bg pr-1 pl-2.5 text-ok">
			<span class="size-[7px] flex-none rounded-full bg-ok" aria-hidden="true"></span>
			<span class="num text-[12.5px] font-medium" data-testid="timer-elapsed">{formatClock(now - timer.running.startedAtEpochMs)}</span>
			<a href={taskHref(timer.running.taskId)} class="max-w-[180px] truncate text-xs text-text-2 hover:underline" data-tip="Abrir la tarea cronometrada" data-testid="timer-task"
				>{timer.running.title}</a
			>
			<button
				type="button"
				class="inline-flex size-[22px] items-center justify-center rounded-full bg-ok/18 text-ok hover:bg-ok/28"
				aria-label="Pausar cronómetro (Ctrl .)"
				data-tip="Pausar: cierra el bloque de tiempo en curso (Ctrl .)"
				onclick={() => act(pauseTimer)}
				data-testid="timer-pause"><Pause size={12} strokeWidth={2} /></button
			>
		</div>
	{:else}
		<button
			type="button"
			class="inline-flex h-7 items-center gap-1.5 rounded-full border border-border px-2.5 text-xs text-text-2 hover:bg-hover"
			data-tip={focused === null
				? 'Reanudar: abre otro bloque en la última tarea cronometrada (Ctrl .)'
				: 'Iniciar el cronómetro de la tarea abierta (Ctrl .)'}
			onclick={() => act(startFocusedOrResume)}
			data-testid="timer-resume"
			data-focused={focused !== null}><Play size={12} strokeWidth={2} aria-hidden="true" />{focused === null ? 'Reanudar' : 'Iniciar esta'}</button
		>
	{/if}
	{#if error !== null}
		<span class="text-xs text-err" role="alert" data-testid="timer-error">{error}</span>
	{/if}
</div>
