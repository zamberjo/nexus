<script lang="ts">
	import { CircleAlert, Info, X } from '@lucide/svelte';
	import { dismissToast, runToastAction, toasts } from '../toasts.svelte';
	import { t } from '../i18n';
</script>

<div class="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[380px] max-w-[90vw] flex-col gap-2" aria-live="polite" data-testid="toasts">
	{#each toasts.list as toast (toast.id)}
		<div
			class="nx-toast-in pointer-events-auto flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[12.5px] shadow-2 {toast.kind === 'error'
				? 'bg-err text-on-err'
				: 'bg-inv-bg text-inv-text'}"
			role={toast.kind === 'error' ? 'alert' : 'status'}
			data-testid="toast"
			data-kind={toast.kind}
		>
			{#if toast.kind === 'error'}<CircleAlert size={15} strokeWidth={2} class="flex-none" aria-hidden="true" />{:else}<Info size={15} strokeWidth={2} class="flex-none opacity-70" aria-hidden="true" />{/if}
			<span class="min-w-0 flex-1" data-testid="toast-message">{toast.message}</span>
			{#if toast.action !== null}
				<button data-tip={toast.action.label === t('shell.toasts.undo') ? t('shell.toasts.undoTip') : toast.action.label} type="button" class="flex-none rounded-md px-2 py-0.5 font-semibold underline-offset-2 hover:underline" onclick={() => runToastAction(toast)} data-testid="toast-action"
					>{toast.action.label}</button
				>
			{/if}
			<button type="button" data-tip={t('shell.toasts.closeTip')} class="flex-none opacity-60 hover:opacity-100" aria-label={t('shell.toasts.closeAria')} onclick={() => dismissToast(toast.id)}><X size={14} strokeWidth={2} /></button>
		</div>
	{/each}
</div>
