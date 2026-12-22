<script lang="ts">
	import { openOnGitHub } from '../task-actions';
	import { showToast } from '../toasts.svelte';
	import { errorMessage } from '../error-message';
	import { goto } from '$app/navigation';
	import { ChevronDown, ChevronUp, Maximize2, X } from '@lucide/svelte';
	import { actionFor } from '../shortcuts';
	import { closeTask, openTask, visibleTaskIds } from '../drawer';
	import Kbd from './Kbd.svelte';
	import TaskDetail from './TaskDetail.svelte';
	import { t } from '../i18n';

	// Detail in a drawer over the current view: the view stays visible and j/k moves to the neighbouring task.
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
	class="nx-drawer-in fixed top-11 right-0 bottom-0 z-40 flex w-[540px] max-w-[92vw] flex-col border-l border-border-strong bg-surface shadow-2"
	aria-label={t('detail.drawer.label')}
	data-testid="drawer"
	data-task-id-open={taskId}
>
	<header class="flex h-11 flex-none items-center gap-1.5 border-b border-border pr-3 pl-4 text-xs text-text-3">
		{#if position !== -1}<span class="num" data-testid="drawer-position">{t('detail.drawer.position', { position: position + 1, total: ids.length })}</span>{/if}
		<button type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label={t('detail.drawer.prevLabel')} data-tip={t('detail.drawer.prevTip')} disabled={position <= 0} onclick={() => step(-1)} data-testid="drawer-prev"
			><ChevronUp size={15} strokeWidth={1.75} /></button
		>
		<button type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label={t('detail.drawer.nextLabel')} data-tip={t('detail.drawer.nextTip')} disabled={position === -1 || position >= ids.length - 1} onclick={() => step(1)} data-testid="drawer-next"
			><ChevronDown size={15} strokeWidth={1.75} /></button
		>
		<div class="flex-1"></div>
		<button data-tip={t('detail.drawer.expandTip')} type="button" class="nx-icon-btn" aria-label={t('detail.drawer.expandLabel')} onclick={() => goto(`/tasks/${taskId}`)} data-testid="drawer-expand"
			><Maximize2 size={15} strokeWidth={1.75} /></button
		>
		<button data-tip={t('detail.drawer.closeTip')} type="button" class="nx-icon-btn" aria-label={t('detail.drawer.closeLabel')} onclick={() => closeTask()} data-testid="drawer-close"><X size={15} strokeWidth={1.75} /></button>
	</header>
	<div class="min-h-0 flex-1 overflow-y-auto px-5 pt-[18px]">
		{#key taskId}<TaskDetail {taskId} layout="drawer" />{/key}
	</div>
	<footer class="flex h-8 flex-none items-center gap-x-3 whitespace-nowrap border-t border-border bg-surface px-5 text-xs text-text-3">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['J', 'K']} /> {t('detail.drawer.hintOther')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['↑', '↓']} /> {t('detail.drawer.hintScroll')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['T']} /> {t('detail.drawer.hintTimer')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['X']} /> {t('detail.drawer.hintComplete')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['F']} /> {t('detail.drawer.hintFull')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Esc']} /> {t('detail.drawer.hintClose')}</span>
	</footer>
</aside>
