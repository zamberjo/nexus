<script lang="ts">
	import { X } from '@lucide/svelte';
	import { page } from '$app/state';
	import { helpFor, type ShortcutGroup } from '../shortcut-help';
	import Kbd from './Kbd.svelte';
	import { rememberFocus } from '../focus-return';
	import { t } from '../i18n';

	/**
	 * Keyboard shortcut help: opens with `?` and closes with Esc, `?` or a click
	 * outside the panel. Shows the global shortcuts and those of the current
	 * screen; the rest on request.
	 */
	let { open = $bindable() }: { open: boolean } = $props();
	let panel = $state<HTMLElement | null>(null);
	let showAll = $state(false);

	const help = $derived(helpFor(page.url.pathname, page.url.searchParams.get('task') !== null));

	$effect(() => {
		if (!open) return;
		const restoreFocus = rememberFocus(() => panel);
		showAll = false;
		panel?.focus();
		return restoreFocus;
	});
</script>

{#if open}
	<div class="nx-scrim-in fixed inset-0 z-50 grid place-items-center bg-scrim p-6" onpointerdown={(e) => e.target === e.currentTarget && (open = false)} role="presentation">
		<div
			bind:this={panel}
			class="nx-palette-in max-h-[80vh] w-[720px] max-w-full overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-2 outline-none"
			role="dialog"
			aria-modal="true"
			aria-labelledby="shortcuts-title"
			tabindex="-1"
			onkeydown={(e) => {
				if (e.key === 'Escape') {
					e.preventDefault();
					e.stopPropagation();
					open = false;
				}
			}}
			data-testid="shortcuts-help"
		>
			<div class="flex items-center justify-between">
				<h2 id="shortcuts-title" class="text-[15px] font-semibold">{t('shell.shortcutsHelp.title')}</h2>
				<button data-tip={t('shell.shortcutsHelp.closeTip')} type="button" class="grid size-7 place-items-center rounded-md text-text-3 hover:bg-hover hover:text-text" onclick={() => (open = false)} aria-label={t('common.close')} data-testid="shortcuts-close"
					><X size={15} aria-hidden="true" /></button
				>
			</div>
			<p class="mt-1 text-[12.5px] text-text-3">{t('shell.shortcutsHelp.note')}</p>
			{#snippet groups(list: readonly ShortcutGroup[], muted: boolean)}
				<div class="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 {muted ? 'opacity-70' : ''}">
					{#each list as group (group.title)}
						<section data-testid="shortcuts-group" data-screen={group.screen} data-active={!muted}>
							<h3 class="text-xs font-semibold {muted ? 'text-text-3' : 'text-text-2'}" data-testid="shortcuts-group-title">{group.title}</h3>
							<ul class="mt-1.5">
								{#each group.items as item (item.label)}
									<li class="flex items-center justify-between gap-3 border-b border-border py-1.5 text-[12.5px] last:border-b-0">
										<span class="text-text-2">{item.label}</span>
										<Kbd keys={item.keys} />
									</li>
								{/each}
							</ul>
						</section>
					{/each}
				</div>
			{/snippet}
			{@render groups(help.active, false)}
			{#if help.others.length > 0}
				<div class="mt-5 border-t border-border pt-3">
					<button
						type="button"
						class="text-[12.5px] text-text-2 underline-offset-2 hover:text-text hover:underline"
						aria-expanded={showAll}
						data-tip={showAll ? t('shell.shortcutsHelp.onlyThisTip') : t('shell.shortcutsHelp.allTip')}
						onclick={() => (showAll = !showAll)}
						data-testid="shortcuts-show-all">{showAll ? t('shell.shortcutsHelp.hideOthers') : t('shell.shortcutsHelp.showOthers', { count: help.others.length })}</button
					>
					{#if showAll}{@render groups(help.others, true)}{/if}
				</div>
			{/if}
		</div>
	</div>
{/if}
