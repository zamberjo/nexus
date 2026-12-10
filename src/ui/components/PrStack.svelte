<script lang="ts">
	import type { LinkedPullRequest } from '#core/domain/task/linked-pull-request';
	import { PR_STATE_LABEL } from '../tones';
	import PrBadge from './PrBadge.svelte';

	/**
	 * PRs de una tarea en un hueco de ancho fijo: la principal (la activa, o la
	 * primera) y «+N» con las demás en el tooltip. Con muchas PRs, la fila no
	 * empuja fuera la estimación.
	 */
	let { prs, taskId, testId = 'task-pr', width = 84 }: { prs: readonly LinkedPullRequest[]; taskId: string; testId?: string; /** Ancho del hueco en px. */ width?: number } = $props();

	const main = $derived(prs.find((p) => p.isActive) ?? prs[0] ?? null);
	const rest = $derived(prs.filter((p) => p !== main));
	const restTip = $derived(rest.map((p) => `#${p.ref.number.value} ${PR_STATE_LABEL[p.state]} · ${p.title}`).join('\n'));
</script>

<div class="flex min-w-0 flex-none items-center gap-1 overflow-hidden" style="width: {width}px">
	{#if main !== null}<PrBadge pr={main} {taskId} {testId} />{/if}
	{#if rest.length > 0}
		<span class="num inline-flex h-5 flex-none cursor-help items-center rounded-sm bg-hover px-1 text-[11px] text-text-2" data-tip={restTip} data-testid="{testId}-more">+{rest.length}</span>
	{/if}
</div>
