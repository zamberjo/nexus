<script lang="ts">
	import { openOnGitHub } from '../task-actions';
	import { showToast } from '../toasts.svelte';
	import { errorMessage } from '../error-message';
	import { goto } from '$app/navigation';
	import { Maximize2, X } from '@lucide/svelte';
	import { actionFor } from '../shortcuts';
	import { closeTask, openTask, visibleTaskIds } from '../drawer';
	import Kbd from './Kbd.svelte';
	import TaskDetail from './TaskDetail.svelte';

	// Detalle en un panel sobre la vista actual: la vista sigue visible y j/k pasa a la tarea vecina.
	let { taskId }: { taskId: string } = $props();

	let ids = $state<string[]>([]);
	$effect(() => {
		void taskId;
		ids = visibleTaskIds();
	});
	const position = $derived(ids.indexOf(taskId));

	function step(offset: number) {
		const current = visibleTaskIds();
		const index = current.indexOf(taskId);
		const next = current[index === -1 ? 0 : index + offset];
		if (next !== undefined) void openTask(next);
	}

	const SHORTCUTS: Record<string, () => void> = {
		escape: () => void closeTask(),
		f: () => void goto(`/tasks/${taskId}`),
		j: () => step(1),
		k: () => step(-1),
		o: () => void openWithToast(taskId)
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"]') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		action();
	}

	async function openWithToast(id: string) {
		const failure = await openOnGitHub(id);
		if (failure !== null) showToast({ kind: 'error', message: errorMessage(failure), action: null });
	}
</script>

<svelte:window onkeydown={onKeydown} />

<aside
	class="nx-drawer-in fixed top-11 right-0 bottom-0 z-40 flex w-[540px] max-w-[92vw] flex-col border-l border-border bg-elevated shadow-2"
	aria-label="Detalle de la tarea"
	data-testid="drawer"
	data-task-id-open={taskId}
>
	<header class="flex h-11 flex-none items-center gap-2 border-b border-border px-4 text-xs text-text-3">
		{#if position !== -1}<span class="num" data-testid="drawer-position">{position + 1} de {ids.length}</span>{/if}
		<div class="flex-1"></div>
		<button data-tip="Abrir el detalle a pantalla completa (F)"
			type="button"
			class="inline-flex h-7 items-center gap-1.5 rounded-md px-1.5 text-text-2 hover:bg-hover"
			aria-label="Abrir a pantalla completa (F)"
			onclick={() => goto(`/tasks/${taskId}`)}
			data-testid="drawer-expand"><Maximize2 size={14} strokeWidth={1.75} /><Kbd keys={['F']} /></button
		>
		<button data-tip="Cerrar el detalle (Esc)"
			type="button"
			class="inline-flex h-7 items-center gap-1.5 rounded-md px-1.5 text-text-2 hover:bg-hover"
			aria-label="Cerrar (Esc)"
			onclick={() => closeTask()}
			data-testid="drawer-close"><X size={14} strokeWidth={1.75} /><Kbd keys={['Esc']} /></button
		>
	</header>
	<div class="min-h-0 flex-1 overflow-y-auto px-5 pt-5">
		{#key taskId}<TaskDetail {taskId} inDrawer />{/key}
	</div>
	<footer class="flex flex-none flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 text-[11.5px] text-text-3">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['j', 'k']} /> otra tarea</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['F']} /> pantalla completa</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Esc']} /> cerrar</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Ctrl', 'Z']} /> deshacer</span>
	</footer>
</aside>
