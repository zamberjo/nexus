<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { startAutoSync } from '../ui/auto-sync';
	import { syncAllProjects, syncStatus } from '../ui/sync-status.svelte';
	import { actionFor } from '../ui/shortcuts';
	import { formatTime } from '../ui/format';
	import { toggleTimer } from '../ui/timer.svelte';
	import TimerBar from '../ui/components/TimerBar.svelte';
	import CommandPalette from '../ui/components/CommandPalette.svelte';

	let { children }: LayoutProps = $props();
	let paletteOpen = $state(false);

	// La raíz no se desmonta al navegar: un único planificador para toda la app.
	onMount(() => startAutoSync(syncAllProjects));

	/** Atajos globales; los de cada vista (j/k, x...) los gestiona la vista. */
	const GLOBAL_SHORTCUTS: Record<string, () => void> = {
		'ctrl+k': () => (paletteOpen = !paletteOpen),
		'alt+1': () => void goto('/'),
		'alt+2': () => void goto('/kanban'),
		'alt+3': () => void goto('/settings'),
		'ctrl+.': () => void toggleTimer()
	};

	function onKeydown(event: KeyboardEvent) {
		const action = actionFor(GLOBAL_SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	const NAV = [
		{ href: '/', label: 'Hoy', testId: 'nav-home', key: 'Alt+1' },
		{ href: '/kanban', label: 'Kanban', testId: 'nav-kanban', key: 'Alt+2' },
		{ href: '/settings', label: 'Ajustes', testId: 'nav-settings', key: 'Alt+3' }
	];
	const isActive = (href: string) => (href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Nexus</title>
</svelte:head>

<svelte:window onkeydown={onKeydown} />

<div class="min-h-screen bg-neutral-950 font-mono text-neutral-300">
	<header class="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-neutral-900 px-6 py-3 text-xs">
		<span class="font-semibold tracking-tight text-neutral-100">nexus</span>
		<nav class="flex gap-4">
			{#each NAV as item (item.href)}
				<a
					href={item.href}
					title={item.key}
					class={isActive(item.href) ? 'text-neutral-100' : 'text-neutral-500 hover:text-neutral-200'}
					data-testid={item.testId}>{item.label}</a
				>
			{/each}
		</nav>
		<TimerBar />
		<span class="ml-auto flex items-center gap-3">
			{#if syncStatus.problem !== null}
				<span class="text-amber-400/90" data-testid="sync-problem">{syncStatus.problem}</span>
			{/if}
			{#if syncStatus.running}
				<span class="text-neutral-600" data-testid="sync-status">sincronizando con GitHub…</span>
			{:else if syncStatus.lastRunAt !== null}
				<span class="text-neutral-600" data-testid="sync-status">sincronizado a las {formatTime(syncStatus.lastRunAt)}</span>
			{/if}
			<button
				type="button"
				class="rounded border border-neutral-800 px-2 py-0.5 text-neutral-500 hover:text-neutral-200"
				onclick={() => (paletteOpen = true)}
				data-testid="palette-open"><kbd>Ctrl</kbd>+<kbd>K</kbd></button
			>
		</span>
	</header>

	{@render children()}
</div>

<CommandPalette bind:open={paletteOpen} />
