<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	import { onMount } from 'svelte';
	import { startAutoSync } from '../ui/auto-sync';
	import { syncAllProjects } from '../ui/sync-status.svelte';

	let { children }: LayoutProps = $props();

	// La raíz no se desmonta al navegar: un único planificador para toda la app.
	onMount(() => startAutoSync(syncAllProjects));
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Nexus</title>
</svelte:head>

{@render children()}
