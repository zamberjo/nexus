<script lang="ts">
	import { TriangleAlert } from '@lucide/svelte';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { t } from '../i18n';

	/**
	 * Wipe everything stored on this machine. Asks you to type BORRAR so a stray
	 * click cannot do it; when done it reloads the app, which starts as freshly
	 * installed.
	 */
	const WORD = t('settings.reset.word');
	let open = $state(false);
	let typed = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function reset(event: SubmitEvent) {
		event.preventDefault();
		if (typed.trim() !== WORD || busy) return;
		busy = true;
		const app = await nexus();
		const result = app.isErr() ? app : await app.value.resetAllData.execute();
		if (result.isErr()) {
			busy = false;
			error = errorMessage(result.error);
			return;
		}
		try {
			localStorage.clear();
		} catch {
			// Without localStorage there is nothing to clear.
		}
		location.replace('/');
	}
</script>

<section class="mt-4 rounded-lg border border-err/30 bg-surface p-5" data-testid="reset-settings">
	<h2 class="text-[13.5px] font-semibold">{t('settings.reset.title')}</h2>
	<p class="mt-1 text-[12.5px] text-text-2">
		{t('settings.reset.text')}
	</p>
	{#if !open}
		<button data-tip={t('settings.reset.openTip')}
			type="button"
			class="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-err/40 px-3 text-[12.5px] font-medium text-err hover:bg-err-bg"
			onclick={() => {
				open = true;
				typed = '';
				error = null;
			}}
			data-testid="reset-open"><TriangleAlert size={14} aria-hidden="true" />{t('settings.reset.open')}</button
		>
	{:else}
		<form class="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-err-bg p-3 text-[12.5px]" onsubmit={reset} data-testid="reset-dialog">
			<label for="reset-confirm-input" class="text-err">{t('settings.reset.confirmBefore')}<span class="num font-semibold">{WORD}</span>{t('settings.reset.confirmAfter')}</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="reset-confirm-input"
				class="num h-8 w-32 rounded-md border border-err/40 bg-surface px-2 text-text"
				bind:value={typed}
				autocomplete="off"
				autofocus
				data-testid="reset-confirm-input"
			/>
			<button data-tip={t('settings.reset.confirmTip')}
				type="submit"
				class="h-8 rounded-md bg-err px-3 font-medium text-on-accent disabled:opacity-40"
				disabled={typed.trim() !== WORD || busy}
				data-testid="reset-confirm">{busy ? t('settings.reset.confirming') : t('settings.reset.confirm')}</button
			>
			<button data-tip={t('settings.reset.cancelTip')} type="button" class="h-8 rounded-md px-3 text-text-2 hover:text-text" onclick={() => (open = false)} data-testid="reset-cancel">{t('common.cancel')}</button>
		</form>
	{/if}
	{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="reset-error">{error}</p>{/if}
</section>
