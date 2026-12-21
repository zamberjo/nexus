<script lang="ts">
	import { RotateCcw, WifiOff } from '@lucide/svelte';
	import { syncAllProjects, syncStatus } from '../sync-status.svelte';
	import { formatTime } from '../format';
	import Kbd from './Kbd.svelte';
	import { t } from '../i18n';

	/**
	 * Shown while the last GitHub sync failed; renders nothing otherwise. Each
	 * screen says what the saved copy is and what happens on reconnect. The
	 * compact form fits the task detail, a single line under its title.
	 */
	let {
		testId,
		retryTestId = null,
		savedCopy,
		onReconnect,
		lead = null,
		compact = false,
		class: extraClass = ''
	}: {
		testId: string;
		retryTestId?: string | null;
		/** «Muestro el tablero de las 17:19»: what the screen shows, given the time of the last good sync. */
		savedCopy: (time: string) => string;
		/** What happens to the user's changes once GitHub is back. */
		onReconnect: string;
		/** Compact form only: the sentence before the problem («No se pudo actualizar #42 desde GitHub: »). */
		lead?: string | null;
		compact?: boolean;
		class?: string;
	} = $props();

	const saved = $derived(syncStatus.lastRunAt === null ? '' : ` ${savedCopy(formatTime(syncStatus.lastRunAt))}.`);
</script>

{#if syncStatus.problem !== null}
	<div class="flex items-center gap-3 rounded-lg bg-err-bg {compact ? 'px-3' : 'px-3.5'} py-2.5 text-[12.5px] {extraClass}" role="alert" data-testid={testId}>
		<WifiOff size={compact ? 16 : 18} strokeWidth={1.75} class="flex-none text-err" aria-hidden="true" />
		{#if compact}
			<span class="min-w-0 flex-1">{lead ?? ''}{syncStatus.problem}.{saved} {onReconnect}</span>
		{:else}
			<div class="flex min-w-0 flex-1 flex-col">
				<span class="font-semibold">{t('common.syncFailed')}</span>
				<span class="text-text-2">{syncStatus.problem}.{saved} {onReconnect}</span>
			</div>
		{/if}
		<button
			type="button"
			class="nx-btn nx-btn-secondary {compact ? 'nx-btn-sm' : ''}"
			data-tip={t('common.syncRetryTip')}
			onclick={() => syncAllProjects()}
			data-testid={retryTestId ?? undefined}><RotateCcw size={compact ? 13 : 14} strokeWidth={1.75} aria-hidden="true" />{t('common.retry')} <Kbd keys={['R']} /></button
		>
	</div>
{/if}
