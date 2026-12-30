<script lang="ts">
	import { ArrowUpRight, BellOff, Check, ChevronDown, ChevronUp, CircleDot, Clock, GitMerge, Play, RefreshCw, Sun, User, WifiOff, X } from '@lucide/svelte';
	import type { InboxEntry } from '#core/application/github-inbox/inbox-view';
	import type { GitHubIssueConversation } from '#core/application/ports/github';
	import type { AppError } from '#core/shared/errors';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { refOf, whyText } from '../github-inbox-format';
	import { age, isJustNow } from '../format';
	import { t } from '../i18n';
	import CommentBody from './CommentBody.svelte';
	import LabelChip from './LabelChip.svelte';
	import Avatar from './Avatar.svelte';
	import Kbd from './Kbd.svelte';

	/**
	 * Detail of an Inbox item in a drawer on the right, without covering the
	 * list: why you see it, the actions, the conversation (fetched from GitHub
	 * on open) and a comment box. If posting fails, the text stays as a draft to
	 * retry.
	 */
	let {
		entry,
		position,
		total,
		taskId,
		linked = [],
		onopenlinked = () => {},
		now,
		onclose,
		onstep,
		ondone,
		onsnooze,
		onmute,
		onopen,
		onplan,
		ontimer
	}: {
		entry: InboxEntry;
		position: number;
		total: number;
		/** Nexus task for that issue; without it the item cannot be planned or timed. */
		taskId: string | null;
		/** Issues the PR closes, with their Nexus task if any. */
		linked?: readonly { key: string; title: string; url: string; taskId: string | null }[];
		onopenlinked?: (linked: { key: string; title: string; url: string; taskId: string | null }) => void;
		now: number;
		onclose: () => void;
		onstep: (offset: number) => void;
		ondone: () => void;
		onsnooze: () => void;
		onmute: () => void;
		onopen: () => void;
		onplan: () => void;
		ontimer: () => void;
	} = $props();

	const item = $derived(entry.item);
	let conversation = $state<GitHubIssueConversation | 'loading' | 'none'>('loading');
	let loadError = $state<string | null>(null);
	/** Draft per item: switching items keeps what was typed. */
	const drafts = new Map<string, string>();
	let draft = $state('');
	let sending = $state(false);
	let sendError = $state<AppError | null>(null);
	let textarea = $state<HTMLTextAreaElement | null>(null);

	$effect(() => {
		const key = item.key;
		const nodeId = item.nodeId;
		draft = drafts.get(key) ?? '';
		sendError = null;
		loadError = null;
		if (nodeId === null || item.kind === 'release') {
			conversation = 'none';
			return;
		}
		conversation = 'loading';
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const got = await app.value.inbox.conversation.execute(nodeId);
			if (item.key !== key) return;
			if (got.isErr()) {
				loadError = errorMessage(got.error);
				conversation = 'none';
				return;
			}
			conversation = got.value ?? 'none';
		})();
	});

	export function reply() {
		textarea?.focus();
	}

	async function send(close: boolean) {
		if (item.nodeId === null || item.kind === 'release' || draft.trim() === '' || sending) return;
		sending = true;
		const app = await nexus();
		if (app.isErr()) return;
		const sent = await app.value.inbox.comment.execute(item.nodeId, item.kind, draft, close);
		sending = false;
		if (sent.isErr()) {
			sendError = sent.error;
			return;
		}
		sendError = null;
		draft = '';
		drafts.delete(item.key);
		const again = await app.value.inbox.conversation.execute(item.nodeId);
		if (again.isOk() && again.value !== null) conversation = again.value;
	}

	const merged = $derived(item.pullRequest !== null && item.pullRequest.state === 'merged');
	const stateLabel = $derived(
		item.pullRequest === null
			? item.kind === 'release'
				? t('githubInbox.drawer.state.release')
				: t('githubInbox.drawer.state.open')
			: merged
				? t('githubInbox.drawer.state.merged')
				: item.pullRequest.draft
					? t('githubInbox.drawer.state.draft')
					: t('githubInbox.drawer.state.open')
	);
	const REVIEW_TEXT = {
		approved: t('githubInbox.drawer.reviewState.approved'),
		changes_requested: t('githubInbox.drawer.reviewState.changesRequested'),
		commented: t('githubInbox.drawer.reviewState.commented'),
		dismissed: t('githubInbox.drawer.reviewState.dismissed')
	} as const;
	const REVIEW_TONE = { approved: 'bg-ok-bg text-ok', changes_requested: 'bg-err-bg text-err', commented: 'bg-hover text-text-2', dismissed: 'bg-hover text-text-3' } as const;
	const iconButton = 'nx-icon-btn nx-icon-btn-sm';
	const button = 'nx-btn nx-btn-secondary';
</script>

<aside
	class="nx-drawer-in fixed top-11 right-0 bottom-0 z-40 flex w-[540px] max-w-[92vw] flex-col border-l border-border-strong bg-surface shadow-2"
	aria-label={t('githubInbox.drawer.label', { ref: refOf(item) })}
	data-testid="gh-drawer"
	data-key={item.key}
>
	<header class="flex h-11 flex-none items-center gap-1.5 border-b border-border pr-3 pl-4">
		<span class="num text-xs text-text-2" data-testid="gh-drawer-ref">{refOf(item)}</span>
		<button type="button" class={iconButton} aria-label={t('githubInbox.actions.open')} data-tip={t('githubInbox.drawer.openTip')} onclick={onopen} data-testid="gh-drawer-open"
			><ArrowUpRight size={14} strokeWidth={1.75} /></button
		>
		<span class="flex-1"></span>
		<button type="button" class={iconButton} aria-label={t('githubInbox.drawer.prev')} data-tip={t('githubInbox.drawer.prev')} disabled={position === 0} onclick={() => onstep(-1)} data-testid="gh-drawer-prev"
			><ChevronUp size={14} strokeWidth={1.75} /></button
		>
		<button type="button" class={iconButton} aria-label={t('githubInbox.drawer.next')} data-tip={t('githubInbox.drawer.next')} disabled={position >= total - 1} onclick={() => onstep(1)} data-testid="gh-drawer-next"
			><ChevronDown size={14} strokeWidth={1.75} /></button
		>
		<span class="num text-[11.5px] text-text-3" data-testid="gh-drawer-position">{t('githubInbox.drawer.position', { position: position + 1, total })}</span>
		<span class="mx-1 h-4 w-px bg-border"></span>
		<button type="button" class={iconButton} aria-label={t('githubInbox.drawer.close')} data-tip={t('githubInbox.drawer.closeTip')} onclick={onclose} data-testid="gh-drawer-close"><X size={14} strokeWidth={1.75} /></button>
		<Kbd keys={['Esc']} />
	</header>

	<div class="min-h-0 flex-1 overflow-auto">
		<section class="flex flex-col gap-3 px-5 pt-[18px] pb-3.5">
			<h2 class="text-xl leading-tight font-semibold" data-testid="gh-drawer-title">{item.title}</h2>
			<div class="flex flex-wrap items-center gap-2 text-xs text-text-3">
				<span class="inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-xs font-medium {merged ? 'bg-pr-merged/15 text-pr-merged' : 'bg-ok-bg text-ok'}"
					>{#if merged}<GitMerge size={13} strokeWidth={1.75} aria-hidden="true" />{:else}<CircleDot size={13} strokeWidth={1.75} aria-hidden="true" />{/if}{stateLabel}</span
				>
				{#each item.labels as label (label.name)}<LabelChip {label} />{/each}
				{#if item.assignees.length > 0}
					<span class="inline-flex items-center gap-1">{t('githubInbox.drawer.assignedTo')} {#each item.assignees as login (login)}<Avatar {login} size={18} /><span class="font-medium text-text-2">@{login}</span>{/each}</span>
				{/if}
			</div>
			<div class="flex items-start gap-2.5 rounded-lg bg-accent-bg px-3 py-2.5" data-testid="gh-drawer-why">
				<User size={16} strokeWidth={1.75} class="mt-0.5 flex-none text-accent" aria-hidden="true" />
				<div class="flex flex-col gap-0.5">
					<span class="text-[11px] font-semibold tracking-wide text-accent">{t('githubInbox.drawer.whyTitle')}</span>
					<span class="text-[13px]">{isJustNow(item.atEpochMs, now) ? `${whyText(item)} · ${age(item.atEpochMs, now)}` : t('githubInbox.drawer.whyLine', { why: whyText(item), age: age(item.atEpochMs, now) })}</span>
				</div>
			</div>
			{#if linked.length > 0}
				<div class="flex flex-col gap-1.5 rounded-lg border border-border px-3 py-2.5" data-testid="gh-drawer-linked">
					<span class="text-[11px] font-semibold tracking-wide text-text-3">{t('githubInbox.drawer.linkedTitle')}</span>
					{#each linked as issue (issue.key)}
						<div class="flex items-center gap-2 text-[13px]" data-testid="gh-drawer-linked-issue" data-key={issue.key}>
							<span class="num flex-none text-xs text-text-2">{issue.key}</span>
							<span class="min-w-0 flex-1 truncate">{issue.title}</span>
							<button
								type="button"
								class="inline-flex h-6 flex-none items-center gap-1 rounded-md border border-border-strong bg-surface px-2 text-xs font-medium hover:bg-hover"
								data-tip={issue.taskId === null ? t('githubInbox.drawer.linkedOpenOnGitHubTip') : t('githubInbox.drawer.linkedOpenTaskTip')}
								onclick={() => onopenlinked(issue)}
								data-testid="gh-drawer-linked-open">{issue.taskId === null ? t('githubInbox.drawer.linkedOpenOnGitHub') : t('githubInbox.drawer.linkedOpenTask')}</button
							>
						</div>
					{/each}
				</div>
			{/if}
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="nx-btn nx-btn-primary"
					disabled={taskId === null}
					data-tip={taskId === null
						? t('githubInbox.drawer.planUnavailableTip')
						: item.kind === 'pull_request'
							? t('githubInbox.drawer.planPrTip')
							: t('githubInbox.drawer.planTip')}
					onclick={onplan}
					data-testid="gh-drawer-plan"><Sun size={14} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.drawer.plan')} <Kbd keys={['p']} /></button
				>
				<button
					type="button"
					class={button}
					disabled={taskId === null}
					data-tip={taskId === null ? t('githubInbox.drawer.timerUnavailableTip') : t('githubInbox.drawer.timerTip')}
					onclick={ontimer}
					data-testid="gh-drawer-timer"><Play size={14} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.drawer.timer')} <Kbd keys={['Ctrl', '↵']} /></button
				>
				<span class="flex-1"></span>
				<button type="button" class={button} data-tip={t('githubInbox.drawer.doneTip')} onclick={ondone} data-testid="gh-drawer-done"><Check size={14} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.drawer.done')} <Kbd keys={['e']} /></button>
				<button type="button" class={button} data-tip={t('githubInbox.drawer.snoozeTip')} onclick={onsnooze} data-testid="gh-drawer-snooze"><Clock size={14} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.drawer.snooze')} <Kbd keys={['s']} /></button>
				<button type="button" class={button} data-tip={t('githubInbox.drawer.muteTip')} onclick={onmute} data-testid="gh-drawer-mute"><BellOff size={14} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.drawer.mute')} <Kbd keys={['m']} /></button>
			</div>
		</section>

		<section class="border-t border-border pb-4">
			{#if conversation === 'loading'}
				<div class="flex flex-col gap-3.5 px-5 py-4" data-testid="gh-drawer-loading">
					{#each [0, 1] as i (i)}
						<div class="flex gap-3">
							<div class="nx-skeleton size-7 flex-none rounded-full"></div>
							<div class="flex flex-1 flex-col gap-2"><div class="nx-skeleton h-[11px] w-[140px]"></div><div class="nx-skeleton h-[11px] w-[96%]"></div><div class="nx-skeleton h-[11px] w-[60%]"></div></div>
						</div>
					{/each}
				</div>
			{:else if conversation === 'none'}
				<p class="px-5 pt-4 text-xs text-text-3" data-testid="gh-drawer-no-conversation">{loadError ?? (item.kind === 'release' ? t('githubInbox.drawer.releaseNoConversation') : t('githubInbox.drawer.noConversation'))}</p>
			{:else}
				<div class="flex items-baseline gap-2 px-5 pt-3.5">
					<span class="text-xs font-semibold text-text-2">{t('githubInbox.drawer.conversation')}</span>
					<span class="num text-[11.5px] text-text-3">{t('githubInbox.drawer.messages', conversation.totalComments + 1)}</span>
				</div>
				{#each [conversation.description, ...conversation.comments] as comment, i (comment.url + i)}
					<article class="flex gap-3 px-5 pt-3.5 pb-1" data-testid="gh-comment">
						<Avatar login={comment.author ?? '?'} size={28} />
						<div class="min-w-0 flex-1">
							<div class="flex items-center gap-2 text-[12.5px]">
								<span class="font-semibold">@{comment.author ?? 'ghost'}</span>
								<span class="text-text-3">{isJustNow(comment.createdAtEpochMs, now) ? age(comment.createdAtEpochMs, now) : t('githubInbox.drawer.ago', { age: age(comment.createdAtEpochMs, now) })}</span>
								{#if comment.author !== null && comment.author === item.author}<span class="inline-flex h-4 items-center rounded-sm border border-border-strong px-1 text-[10.5px] font-semibold text-text-2">{t('githubInbox.drawer.author')}</span>{/if}
								{#if comment.kind === 'review' && comment.reviewState !== null}
									<span class="inline-flex h-[18px] items-center rounded-sm px-1.5 text-[11px] font-medium {REVIEW_TONE[comment.reviewState]}" data-testid="gh-review-state">{REVIEW_TEXT[comment.reviewState]}</span>
								{/if}
								{#if comment.kind === 'review_comment' && comment.path !== null}
									<span class="num inline-flex h-[18px] max-w-[220px] items-center truncate rounded-sm bg-hover px-1.5 text-[11px] text-text-2" data-tip={t('githubInbox.drawer.reviewPathTip', { path: comment.path })} data-testid="gh-review-path">{comment.path}</span>
								{/if}
							</div>
							<div class="mt-1 text-[13.5px]">
								{#if comment.bodyHtml.trim() === ''}<span class="text-text-3 italic">{t('githubInbox.drawer.noDescription')}</span>{:else}<CommentBody {comment} testId="gh-comment-body" />{/if}
							</div>
						</div>
					</article>
				{/each}
			{/if}
		</section>
	</div>

	{#if item.nodeId !== null && item.kind !== 'release'}
		<form
			class="flex flex-none flex-col gap-2.5 border-t border-border bg-surface px-5 py-3"
			onsubmit={(e) => {
				e.preventDefault();
				void send(false);
			}}
			data-testid="gh-comment-form"
		>
			{#if sendError !== null}
				<div class="flex items-center gap-2 rounded-lg bg-err-bg px-3 py-2 text-[12.5px] text-err" role="alert" data-testid="gh-comment-error">
					<WifiOff size={16} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
					<span class="flex-1"
						>{sendError.kind === 'NetworkError' ? t('githubInbox.drawer.sendOffline') : t('githubInbox.drawer.sendFailed', { error: errorMessage(sendError) })}</span
					>
					<button type="button" class="inline-flex h-6 items-center gap-1 rounded-md border border-border-strong bg-surface px-2 text-xs font-medium text-text hover:bg-hover" data-tip={t('githubInbox.drawer.retryTip')} onclick={() => send(false)} data-testid="gh-comment-retry"
						><RefreshCw size={12} strokeWidth={1.75} aria-hidden="true" />{t('common.retry')}</button
					>
				</div>
			{/if}
			<textarea
				bind:this={textarea}
				bind:value={draft}
				oninput={() => drafts.set(item.key, draft)}
				onkeydown={(e) => {
					if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
						e.preventDefault();
						e.stopPropagation();
						void send(false);
					}
					if (e.key === 'Escape') {
						e.stopPropagation();
						textarea?.blur();
					}
				}}
				rows="3"
				placeholder={t('githubInbox.drawer.commentPlaceholder')}
				aria-label={t('githubInbox.drawer.commentLabel')}
				class="w-full resize-none rounded-lg border border-border-strong bg-bg px-3 py-2.5 text-[13.5px] outline-none placeholder:text-text-3 focus:border-accent-solid"
				data-testid="gh-comment-input"
			></textarea>
			<div class="flex items-center gap-2.5">
				<span class="text-[11.5px] text-text-3">{t('githubInbox.drawer.markdownHint')} <span class="font-mono">@</span> {t('githubInbox.drawer.mentionHint')}</span>
				<span class="flex-1"></span>
				<button type="button" class={button} disabled={draft.trim() === '' || sending} data-tip={item.kind === 'issue' ? t('githubInbox.drawer.closeIssueTip') : t('githubInbox.drawer.closePrTip')} onclick={() => send(true)} data-testid="gh-comment-close"
					>{t('githubInbox.drawer.commentAndClose')}</button
				>
				<button
					type="submit"
					class="nx-btn nx-btn-primary"
					disabled={draft.trim() === '' || sending}
					data-tip={t('githubInbox.drawer.commentTip')}
					data-testid="gh-comment-send">{t('githubInbox.drawer.comment')} <Kbd keys={['Ctrl', '↵']} /></button
				>
			</div>
		</form>
	{/if}

	<footer class="flex h-[34px] flex-none items-center gap-3.5 border-t border-border px-4 text-[11.5px] text-text-3">
		<span class="inline-flex items-center gap-1"><Kbd keys={['j', 'k']} /> {t('githubInbox.hints.otherItem')}</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['e']} /> {t('githubInbox.hints.done')}</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['s']} /> {t('githubInbox.hints.snooze')}</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['m']} /> {t('githubInbox.hints.mute')}</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['r']} /> {t('githubInbox.hints.reply')}</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['Esc']} /> {t('githubInbox.hints.close')}</span>
	</footer>
</aside>
