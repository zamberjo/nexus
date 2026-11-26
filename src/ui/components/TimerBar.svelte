<script lang="ts">
	import { onMount } from 'svelte';
	import type { AppError } from '#core/shared/errors';
	import { formatClock } from '../format';
	import { errorMessage } from '../error-message';
	import { pauseTimer, refreshTimer, resumeTimer, timer } from '../timer.svelte';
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

	async function act(action: () => Promise<AppError | null>) {
		const failure = await action();
		error = failure === null ? null : errorMessage(failure);
	}
</script>

<div class="flex items-center gap-3 text-xs" data-testid="timer-bar">
	{#if timer.running !== null}
		<span class="text-emerald-400">●</span>
		<a href="/tasks/{timer.running.taskId}" class="max-w-56 truncate text-neutral-200 hover:underline" data-testid="timer-task">{timer.running.title}</a>
		<span class="tabular-nums text-neutral-300" data-testid="timer-elapsed">{formatClock(now - timer.running.startedAtEpochMs)}</span>
		<button type="button" class="text-neutral-500 hover:text-neutral-200" onclick={() => act(pauseTimer)} data-testid="timer-pause"
			>pausar</button
		>
	{:else}
		<span class="text-neutral-600">sin cronómetro</span>
		<button type="button" class="text-neutral-500 hover:text-neutral-200" onclick={() => act(resumeTimer)} data-testid="timer-resume"
			>reanudar</button
		>
	{/if}
	{#if error !== null}
		<span class="text-red-400" role="alert" data-testid="timer-error">{error}</span>
	{/if}
</div>
