<script lang="ts">
	import { ChevronDown, ChevronRight } from '@lucide/svelte';
	import type { GitHubComment } from '#core/application/ports/github';
	import GitHubMarkdown from './GitHubMarkdown.svelte';
	import { t } from '../i18n';

	/** Text of a comment. One hidden on GitHub starts folded, with the reason, like there. */
	let { comment, testId }: { comment: GitHubComment; testId: string } = $props();
	const REASON = {
		resolved: 'labels.hiddenComment.resolved',
		outdated: 'labels.hiddenComment.outdated',
		'off-topic': 'labels.hiddenComment.offTopic',
		duplicate: 'labels.hiddenComment.duplicate',
		spam: 'labels.hiddenComment.spam',
		abuse: 'labels.hiddenComment.abuse',
		'low-quality': 'labels.hiddenComment.lowQuality',
		other: 'labels.hiddenComment.other'
	} as const;
	let open = $state(false);
</script>

{#if comment.hidden !== null}
	<button
		type="button"
		class="flex w-fit items-center gap-1 rounded-md text-left text-[12.5px] text-text-3 hover:text-text"
		aria-expanded={open}
		data-tip={open ? t('labels.hiddenComment.hideTip') : t('labels.hiddenComment.showTip')}
		onclick={() => (open = !open)}
		data-testid="comment-hidden"
		data-reason={comment.hidden}
		>{#if open}<ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />{:else}<ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />{/if}{t(REASON[comment.hidden])}</button
	>
{/if}
{#if comment.hidden === null || open}<GitHubMarkdown html={comment.bodyHtml} {testId} />{/if}
