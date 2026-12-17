<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Database, Inbox, KanbanSquare, Keyboard, Palette, SlidersHorizontal, UserRound } from '@lucide/svelte';
	import { SETTINGS_SECTIONS, sectionForKey } from '../../ui/settings-sections';
	import { isTyping } from '../../ui/shortcuts';
	import Kbd from '../../ui/components/Kbd.svelte';

	/**
	 * Ajustes en seis subpáginas (rediseño 1.1) con su navegación a la
	 * izquierda; 1–6 cambian de subpágina y «Atajos de teclado» abre la ayuda.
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

	const openHelp = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
</script>

<svelte:window onkeydown={onKeydown} />

<main class="flex h-full min-h-0">
	<nav class="flex w-[216px] flex-none flex-col gap-0.5 pt-5 pr-3 pl-5" aria-label="Secciones de Ajustes" data-testid="settings-nav">
		<h1 class="px-2 pb-3 text-xl font-semibold tracking-[-0.015em]">Ajustes</h1>
		{#each SETTINGS_SECTIONS as section, i (section.id)}
			{@const Icon = ICONS[section.id]}
			<a
				href="/settings/{section.id}"
				class="flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] {current === section.id ? 'bg-active font-medium text-text' : 'text-text-2 hover:bg-hover hover:text-text'}"
				aria-current={current === section.id ? 'page' : undefined}
				data-tip="{section.title}: {section.subtitle} ({i + 1})"
				data-testid="settings-nav-{section.id}"
				><Icon size={15} strokeWidth={1.75} aria-hidden="true" /><span class="flex-1">{section.title}</span><Kbd keys={[String(i + 1)]} /></a
			>
		{/each}
		<div class="flex-1"></div>
		<button type="button" class="mb-3 flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] text-text-2 hover:bg-hover hover:text-text" data-tip="Ver todos los atajos de teclado (?)" onclick={openHelp} data-testid="settings-shortcuts"
			><Keyboard size={15} strokeWidth={1.75} aria-hidden="true" /><span class="flex-1 text-left">Atajos de teclado</span><Kbd keys={['?']} /></button
		>
	</nav>
	<div class="min-h-0 flex-1 overflow-y-auto px-8 pt-5 pb-12">
		<div class="max-w-[760px]">{@render children()}</div>
	</div>
</main>
