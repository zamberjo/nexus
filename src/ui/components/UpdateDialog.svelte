<script lang="ts">
	import { CircleCheck, Download, ExternalLink, Power, X } from '@lucide/svelte';
	import { rememberFocus } from '../focus-return';
	import { openReleasePage, startUpdate, updates } from '../updates.svelte';
	import GitHubMarkdown from './GitHubMarkdown.svelte';
	import { t } from '../i18n';

	/**
	 * The new version only runs after quitting, and with a tray closing the
	 * window doesn't quit, so the last step offers to do it.
	 */
	let { onquit }: { onquit: () => Promise<void> } = $props();
	let panel = $state<HTMLElement | null>(null);
	let quitting = $state(false);
	const finished = $derived(updates.install.state === 'installed' || updates.install.state === 'opened');
	const progress = $derived(updates.install.state === 'running' ? updates.install.progress : null);
	const percent = $derived(progress?.phase === 'downloading' ? progress.percent : null);
	const close = () => (updates.open = false);

	$effect(() => {
		if (!updates.open) return;
		const restoreFocus = rememberFocus(() => panel);
		panel?.focus();
		return restoreFocus;
	});

	async function quit() {
		quitting = true;
		await onquit();
	}
</script>

{#if updates.open && updates.available !== null}
	{const update = $derived(updates.available)}
	<div class="nx-scrim-in fixed inset-0 z-50 grid place-items-center bg-scrim p-6" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
		<div
			bind:this={panel}
			class="nx-palette-in flex max-h-full w-[520px] max-w-full flex-col rounded-xl border border-border bg-surface shadow-2 outline-none"
			role="dialog"
			aria-modal="true"
			aria-labelledby="update-title"
			tabindex="-1"
			onkeydown={(e) => {
				if (e.key !== 'Escape') return;
				e.preventDefault();
				e.stopPropagation();
				close();
			}}
			data-testid="update-dialog"
		>
			<header class="flex items-center gap-2 border-b border-border py-3 pr-3 pl-5">
				<h2 id="update-title" class="flex-1 text-[15px] font-semibold" data-testid="update-title">{t('shell.update.title', { version: update.version })}</h2>
				<button type="button" class="nx-icon-btn" aria-label={t('shell.update.close')} data-tip={t('shell.update.closeTip')} onclick={close} data-testid="update-close"><X size={15} strokeWidth={1.75} /></button>
			</header>
			<div class="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-[13px]">
				{#if update.notesHtml.trim() === ''}<p class="text-text-3">{t('shell.update.noNotes')}</p>{:else}<GitHubMarkdown html={update.notesHtml} testId="update-notes" />{/if}
			</div>
			<footer class="flex flex-col gap-3 border-t border-border px-5 py-3.5">
				{#if finished}
					<p class="flex items-start gap-2 text-[12.5px] text-text-2" role="status" data-testid="update-finished"><CircleCheck size={15} strokeWidth={1.75} class="mt-0.5 flex-none text-ok" aria-hidden="true" />{t(updates.install.state === 'installed' ? 'shell.update.installed' : 'shell.update.opened')}</p>
				{:else if progress !== null}
					<div class="flex flex-col gap-2" data-testid="update-progress" data-phase={progress.phase}>
						<p class="flex justify-between text-[12.5px] text-text-2" role="status">
							<span>{t(progress.phase === 'downloading' ? 'shell.update.downloading' : 'shell.update.installing')}</span>
							{#if percent !== null}<span class="num">{t('shell.update.percent', { percent })}</span>{/if}
						</p>
						<div class="h-1.5 overflow-hidden rounded-full bg-hover" role="progressbar" aria-label={t('shell.update.progressLabel')} aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent ?? undefined}>
							<div class="h-full rounded-full bg-accent-solid {percent === null ? 'nx-progress-indeterminate w-1/3' : 'transition-[width]'}" style:width={percent === null ? null : `${percent}%`}></div>
						</div>
					</div>
				{:else if updates.install.state === 'error'}
					<p class="text-[12.5px] text-err" role="alert" data-testid="update-error">{updates.install.message}</p>
				{:else if update.installer === null}
					<p class="text-[12.5px] text-text-2" data-testid="update-manual">{t('shell.update.manual')}</p>
				{:else}
					<p class="text-[12.5px] text-text-2">{t('shell.update.how')}</p>
				{/if}
				<div class="flex items-center justify-end gap-2">
					{#if update.installer !== null}
						<button type="button" class="nx-btn nx-btn-ghost" data-tip={t('shell.update.pageTip')} onclick={openReleasePage} data-testid="update-page"><ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />{t('shell.update.page')}</button>
					{/if}
					{#if finished}
						<button type="button" class="nx-btn nx-btn-primary" data-tip={t('shell.update.quitTip')} disabled={quitting} onclick={quit} data-testid="update-quit"><Power size={14} strokeWidth={1.75} aria-hidden="true" />{t('shell.update.quit')}</button>
					{:else if update.installer === null}
						<button type="button" class="nx-btn nx-btn-primary" data-tip={t('shell.update.pageTip')} onclick={openReleasePage} data-testid="update-page"><ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />{t('shell.update.page')}</button>
					{:else}
						<button type="button" class="nx-btn nx-btn-primary" data-tip={t('shell.update.installTip')} disabled={progress !== null} onclick={startUpdate} data-testid="update-install"
							><Download size={14} strokeWidth={1.75} aria-hidden="true" />{t('shell.update.install')}</button
						>
					{/if}
				</div>
			</footer>
		</div>
	</div>
{/if}
