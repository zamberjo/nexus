<script lang="ts">
	import { page } from '$app/state';
	import { ArrowLeft } from '@lucide/svelte';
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

<main class="mx-auto max-w-[760px] px-8 pt-6 pb-12">
	<button data-tip="Salir de la pantalla completa y volver a donde estabas (F o Esc)" type="button" class="mb-4 inline-flex items-center gap-1.5 text-xs text-text-3 hover:text-text" onclick={() => history.back()} data-testid="detail-back"
		><ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />Volver <Kbd keys={['F']} /> <Kbd keys={['Esc']} /></button
	>
	{#key taskId}<TaskDetail {taskId} />{/key}
</main>
