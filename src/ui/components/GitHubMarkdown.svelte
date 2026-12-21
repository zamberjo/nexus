<script lang="ts">
	import { disableCheckboxes, sanitizeGitHubHtml } from '../safe-html';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { showToast } from '../toasts.svelte';

	/**
	 * GitHub markdown (already rendered to HTML by GitHub), sanitized and styled
	 * like the app. GitHub links open in the system browser; other links are
	 * copied, since only GitHub links are opened.
	 */
	let { html, testId }: { html: string; testId: string } = $props();
	let root = $state<HTMLElement | null>(null);
	const clean = $derived(sanitizeGitHubHtml(html));

	$effect(() => {
		void clean;
		if (root !== null) disableCheckboxes(root);
	});

	async function onclick(event: MouseEvent) {
		const link = (event.target as Element).closest('a[href]');
		if (link === null) return;
		event.preventDefault();
		const href = link.getAttribute('href') ?? '';
		if (href.startsWith('https://github.com/')) {
			const app = await nexus();
			if (app.isErr()) return;
			const opened = await app.value.links.open.execute(href);
			if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
			return;
		}
		try {
			await navigator.clipboard.writeText(href);
			showToast({ kind: 'info', message: `Enlace copiado (solo se abren enlaces de GitHub): ${href}`, action: null });
		} catch {
			showToast({ kind: 'info', message: `Solo se abren enlaces de GitHub: ${href}`, action: null });
		}
	}
</script>

<!-- Delegated clicks on the links inside: links already get Enter from the keyboard, so the wrapper needs no key handler. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="nx-markdown" bind:this={root} {onclick} data-testid={testId}>{@html clean}</div>
