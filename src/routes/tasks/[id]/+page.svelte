<script lang="ts">
	import { page } from '$app/state';
	import { ArrowLeft, Minimize2 } from '@lucide/svelte';
	import Kbd from '../../../ui/components/Kbd.svelte';
	import TaskDetail from '../../../ui/components/TaskDetail.svelte';
	import { actionFor } from '../../../ui/shortcuts';
	import { openOnGitHub } from '../../../ui/task-actions';
	import { showToast } from '../../../ui/toasts.svelte';
	import { errorMessage } from '../../../ui/error-message';

	// Detalle a pantalla completa: lo mismo que el drawer, con más espacio, y sus atajos.
	const taskId = $derived(page.params.id ?? '');

	async function openWithToast() {
		const failure = await openOnGitHub(taskId);
		if (failure !== null) showToast({ kind: 'error', message: errorMessage(failure), action: null });
	}

	const SHORTCUTS: Record<string, () => void> = {
		o: () => void openWithToast(),
		escape: () => history.back(),
		// Quitar la pantalla completa: vuelve a donde estabas, con el panel abierto si venías de él.
		f: () => history.back()
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"]') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<main class="flex h-full flex-col">
	<div class="flex h-11 flex-none items-center gap-2 border-b border-border px-5">
		<button data-tip="Salir de la pantalla completa y volver a donde estabas (Esc)" type="button" class="nx-btn nx-btn-ghost" onclick={() => history.back()} data-testid="detail-back"
			><ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />Volver <Kbd keys={['Esc']} /></button
		>
		<div class="flex-1"></div>
		<button data-tip="Volver al panel o a la pantalla de antes (F)" type="button" class="nx-icon-btn" aria-label="Volver al panel (F)" onclick={() => history.back()} data-testid="detail-collapse"
			><Minimize2 size={15} strokeWidth={1.75} /></button
		>
	</div>
	<div class="min-h-0 flex-1 overflow-y-auto px-8 pt-6">
		<div class="mx-auto max-w-[1200px]">
			{#key taskId}<TaskDetail {taskId} />{/key}
		</div>
	</div>
</main>
