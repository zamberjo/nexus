<script lang="ts">
	import { FilePenLine } from '@lucide/svelte';
	import { descriptionChanges, editorName } from '../description-changes.svelte';
	import { t } from '../i18n';

	/** Mark of a task whose description someone changed since it was last opened. */
	let { taskId }: { taskId: string } = $props();
	const change = $derived(descriptionChanges.byTask[taskId]);
</script>

{#if change !== undefined}
	<span class="inline-flex flex-none text-accent" data-tip={t('labels.descriptionChanged.markTip', { editor: editorName(change.editor) })} data-testid="description-changed"><FilePenLine size={14} strokeWidth={1.75} aria-hidden="true" /></span>
{/if}
