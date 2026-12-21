<script lang="ts">
	import { GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft } from '@lucide/svelte';
	import type { LinkedPullRequest } from '#core/domain/task/linked-pull-request';
	import { PR_STATE_LABEL, PR_STATE_TONE } from '../tones';
	import { openOnGitHub } from '../task-actions';
	import { t } from '../i18n';

	// PR vinculada: icono y número con el tinte de su estado; el estado en texto para lectores de pantalla.
	let { pr, taskId, testId = 'task-pr', showState = false }: { pr: LinkedPullRequest; taskId: string; testId?: string; /** El estado en texto visible (densidad cómoda). */ showState?: boolean } = $props();
	const stateText = $derived(PR_STATE_LABEL[pr.state].charAt(0).toUpperCase() + PR_STATE_LABEL[pr.state].slice(1));
	const Icon = $derived(
		pr.state === 'merged' ? GitMerge : pr.state === 'closed' ? GitPullRequestClosed : pr.state === 'draft' ? GitPullRequestDraft : GitPullRequest
	);
</script>

<!-- Un enlace no saldría de la webview: la PR se abre en el navegador del sistema. -->
<button
	type="button"
	onclick={(e) => {
		e.preventDefault();
		e.stopPropagation();
		void openOnGitHub(taskId, pr.ref.number.value);
	}}
	data-tip={t('kanban.chips.prTip', { number: pr.ref.number.value, state: PR_STATE_LABEL[pr.state], title: pr.title })}
	class="inline-flex h-5 flex-none items-center gap-1 rounded-sm px-1.5 text-[11px] font-medium whitespace-nowrap hover:underline"
	style="background: color-mix(in srgb, {PR_STATE_TONE[pr.state]} 13%, transparent); color: {PR_STATE_TONE[pr.state]}"
	data-testid={testId}><Icon size={12} strokeWidth={2} aria-hidden="true" /><span class="num">#{pr.ref.number.value}</span> {#if showState}<span data-testid="{testId}-state">{stateText}</span>{:else}<span class="sr-only">{PR_STATE_LABEL[pr.state]}</span>{/if}</button
>
