<script lang="ts">
	import { disableCheckboxes, sanitizeGitHubHtml } from '../safe-html';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { showToast } from '../toasts.svelte';

	/**
	 * GitHub markdown (already rendered to HTML by GitHub), sanitized and styled
	 * like the app. Its links open in the system browser.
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
		const app = await nexus();
		if (app.isErr()) return;
		const opened = await app.value.links.open.execute(link.getAttribute('href') ?? '');
		if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
	}

	/** The middle button doesn't fire `click`. */
	const onauxclick = (event: MouseEvent) => (event.button === 1 ? onclick(event) : undefined);
</script>

<!-- Delegated clicks on the links inside: links already get Enter from the keyboard, so the wrapper needs no key handler. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="nx-markdown" bind:this={root} {onclick} {onauxclick} data-testid={testId}>{@html clean}</div>
