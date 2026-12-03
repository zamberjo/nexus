<script lang="ts">
	import { page } from '$app/state';
	import { ArrowLeft } from '@lucide/svelte';
	import TaskDetail from '../../../ui/components/TaskDetail.svelte';

	// Detalle a pantalla completa: lo mismo que el drawer, con más espacio.
	const taskId = $derived(page.params.id ?? '');
</script>

<main class="mx-auto max-w-[760px] px-8 pt-6 pb-12">
	<button data-tip="Volver a la pantalla anterior" type="button" class="mb-4 inline-flex items-center gap-1.5 text-xs text-text-3 hover:text-text" onclick={() => history.back()} data-testid="detail-back"
		><ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />Volver</button
	>
	{#key taskId}<TaskDetail {taskId} />{/key}
</main>
