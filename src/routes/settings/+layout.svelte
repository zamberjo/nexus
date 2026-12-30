<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Database, Inbox, Info, KanbanSquare, Keyboard, Palette, SlidersHorizontal, UserRound } from '@lucide/svelte';
	import { SETTINGS_SECTIONS, sectionForKey } from '#ui/settings-sections';
	import { about } from '#ui/about.svelte';
	import { isTyping } from '#ui/shortcuts';
	import { shortcutsHelp } from '#ui/shortcuts-help.svelte';
	import Kbd from '#ui/components/Kbd.svelte';
	import { t } from '#ui/i18n';

	/**
	 * Ajustes in six subpages (redesign 1.1) with their navigation on the left;
	 * 1–6 switch subpage and «Atajos de teclado» opens the help.
	 */
	let { children }: { children: Snippet } = $props();
	const current = $derived(page.params.section ?? '');
	const ICONS = { apariencia: Palette, preferencias: SlidersHorizontal, cuenta: UserRound, projects: KanbanSquare, inbox: Inbox, datos: Database } as const;

	function onKeydown(event: KeyboardEvent) {
		if (event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"], [data-testid="shortcuts-help"]') !== null) return;
		const section = sectionForKey(event.key);
		if (section === null) return;
		event.preventDefault();
		void goto(`/settings/${section}`);
	}

</script>

<svelte:window onkeydown={onKeydown} />

<main class="flex h-full min-h-0">
	<nav class="flex w-[216px] flex-none flex-col gap-0.5 pt-5 pr-3 pl-5" aria-label={t('settings.nav.label')} data-testid="settings-nav">
		<h1 class="px-2 pb-3 text-xl font-semibold tracking-[-0.015em]">{t('settings.title')}</h1>
		{#each SETTINGS_SECTIONS as section, i (section.id)}
			{const Icon = $derived(ICONS[section.id])}
			<a
				href="/settings/{section.id}"
				class="flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] {current === section.id ? 'bg-active font-medium text-text' : 'text-text-2 hover:bg-hover hover:text-text'}"
				aria-current={current === section.id ? 'page' : undefined}
				data-tip={t('settings.nav.sectionTip', { title: section.title, subtitle: section.subtitle, key: i + 1 })}
				data-testid="settings-nav-{section.id}"
				><Icon size={15} strokeWidth={1.75} aria-hidden="true" /><span class="flex-1">{section.title}</span><Kbd keys={[String(i + 1)]} /></a
			>
		{/each}
		<div class="flex-1"></div>
		<button type="button" class="flex h-[30px] items-center gap-2 rounded-md px-2 text-left text-[13px] text-text-2 hover:bg-hover hover:text-text" data-tip={t('about.openTip')} onclick={() => (about.open = true)} data-testid="settings-about"
			><Info size={15} strokeWidth={1.75} aria-hidden="true" />{t('about.open')}</button
		>
		<button type="button" class="mb-3 flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] text-text-2 hover:bg-hover hover:text-text" data-tip={t('settings.nav.shortcutsTip')} onclick={() => (shortcutsHelp.open = true)} data-testid="settings-shortcuts"
			><Keyboard size={15} strokeWidth={1.75} aria-hidden="true" /><span class="flex-1 text-left">{t('settings.nav.shortcuts')}</span><Kbd keys={['?']} /></button
		>
	</nav>
	<div class="min-h-0 flex-1 overflow-y-auto px-8 pt-5 pb-12">
		<div class="max-w-[760px]">{@render children()}</div>
	</div>
</main>
