<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick, untrack } from 'svelte';
	import {
		AlignJustify,
		ArrowUpRight,
		AtSign,
		Bell,
		BellOff,
		Check,
		ChevronDown,
		CircleCheck,
		CircleX,
		Clock,
		Eye,
		GitMerge,
		GitPullRequest,
		GitPullRequestDraft,
		List,
		MailOpen,
		MessageSquare,
		Play,
		RefreshCw,
		Search,
		SlidersHorizontal,
		Sun,
		Tag,
		TriangleAlert,
		User,
		WifiOff,
		Circle,
		FolderGit2,
		Undo2,
		X
	} from '@lucide/svelte';
	import { INBOX_GROUPS, type InboxGroup, type InboxItem } from '#core/application/github-inbox/inbox-items';
	import type { InboxEntry } from '#core/application/github-inbox/inbox-view';
	import type { Task } from '#core/domain/task/task';
	import { nexus } from '#ui/nexus';
	import { errorMessage } from '#ui/error-message';
	import { dataVersion } from '#ui/data-version.svelte';
	import { actionFor, isTyping } from '#ui/shortcuts';
	import { age, formatTime, parseClock } from '#ui/format';
	import { showToast } from '#ui/toasts.svelte';
	import { planForDay, toggleTaskTimer } from '#ui/task-actions';
	import { openTask } from '#ui/drawer';
	import { githubInbox, loadGitHubInbox, refreshGitHubInbox, triage } from '#ui/github-inbox.svelte';
	import { GROUP_INFO, byRepository, reasonChip, refOf, returnsAt, snoozeOptions, type ReasonTone } from '#ui/github-inbox-format';
	import { PR_STATE_TONE } from '#ui/tones';
	import Kbd from '#ui/components/Kbd.svelte';
	import DatePicker from '#ui/components/DatePicker.svelte';
	import GitHubItemDrawer from '#ui/components/GitHubItemDrawer.svelte';
	import SavedSearchView from '#ui/components/SavedSearchView.svelte';
	import type { SavedSearch } from '#core/application/ports/github-inbox';
	import { t } from '#ui/i18n';

	/**
	 * GitHub Inbox: what is asked of you, your PRs that need something, what is
	 * waiting and what you follow. Keyboard triage (j/k, e, s, m) and the detail
	 * in a panel on the right. The downloaded copy is shown offline too.
	 */
	type ViewMode = 'grouped' | 'list';
	const view = $derived<ViewMode>(page.url.searchParams.get('view') === 'list' ? 'list' : 'grouped');
	const groupFilter = $derived<InboxGroup | null>(INBOX_GROUPS.find((g) => g === page.url.searchParams.get('group')) ?? null);
	const unreadOnly = $derived(page.url.searchParams.get('unread') === '1');
	/** `?repo=owner/name` keeps only that repository; `?snoozed=1` shows the snoozed items. */
	const repoFilter = $derived(page.url.searchParams.get('repo'));
	const showSnoozed = $derived(page.url.searchParams.get('snoozed') === '1');
	let repoMenu = $state(false);
	/** With the panel open the search is an icon; it expands on click or with /. */
	let searchOpen = $state(false);
	let text = $state('');
	let selectedKey = $state<string | null>(null);
	let openKey = $state<string | null>(null);
	let collapsedGroups = $state<ReadonlySet<InboxGroup>>(new Set());
	let collapsedRepos = $state<ReadonlySet<string>>(new Set());
	const repoKey = (group: InboxGroup, repository: string) => `${group}/${repository}`;
	let snoozeFor = $state<readonly string[] | null>(null);
	let customDay = $state<string | null>(null);
	let customTime = $state('09:00');
	let pendingV = false;
	let searchInput = $state<HTMLInputElement | null>(null);
	let drawer = $state<{ reply: () => void } | null>(null);
	/** «14 min» ages only need to move every half minute. */
	const AGE_REFRESH_MS = 30_000;
	let now = $state(Date.now());
	let tasksByKey = $state<ReadonlyMap<string, Task>>(new Map());
	/** With `?search=<id>` that saved search is shown instead of the Inbox. */
	const searchId = $derived(page.url.searchParams.get('search'));
	let savedSearches = $state<readonly SavedSearch[] | null>(null);
	const savedSearch = $derived(searchId === null ? null : (savedSearches?.find((s) => s.id === searchId) ?? null));

	$effect(() => {
		const handle = setInterval(() => (now = Date.now()), AGE_REFRESH_MS);
		return () => clearInterval(handle);
	});

	$effect(() => {
		void loadGitHubInbox();
		void refreshGitHubInbox();
	});

	// Nexus tasks by issue: «Planificar hoy» and «Cronometrar» only apply to what is already a task.
	$effect(() => {
		void dataVersion.value;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const searches = await app.value.inbox.searches.list.execute();
			if (searches.isOk()) savedSearches = searches.value;
			const all = await app.value.tasks.inbox.execute();
			if (all.isOk()) tasksByKey = new Map(all.value.tasks.filter((t) => t.github !== null).map((t) => [t.github!.issue.toString().toLowerCase(), t]));
		})();
	});

	const inbox = $derived(githubInbox.value);
	const offline = $derived(githubInbox.error?.kind === 'NetworkError');
	const entries = $derived.by(() => {
		const all = inbox?.view.entries ?? [];
		const q = text.trim().toLowerCase();
		return all.filter(
			(e) =>
				(groupFilter === null || e.item.group === groupFilter) &&
				(!unreadOnly || e.unread) &&
				(repoFilter === null || e.item.repository.toLowerCase() === repoFilter.toLowerCase()) &&
				(q === '' || e.item.title.toLowerCase().includes(q) || refOf(e.item).toLowerCase().includes(q) || (e.item.actor ?? '').toLowerCase().includes(q))
		);
	});
	const grouped = $derived(
		INBOX_GROUPS.map((group) => {
			const list = entries.filter((e) => e.item.group === group);
			return { group, entries: list, unread: list.filter((e) => e.unread).length, repositories: byRepository(list) };
		}).filter((g) => g.entries.length > 0)
	);
	/** In screen order: items in collapsed groups and repositories are skipped by j/k. */
	const navigable = $derived(
		view === 'grouped'
			? grouped
					.filter((g) => !collapsedGroups.has(g.group))
					.flatMap((g) => g.repositories.filter((r) => !collapsedRepos.has(repoKey(g.group, r.repository))).flatMap((r) => r.entries))
			: entries
	);
	const selected = $derived(navigable.find((e) => e.item.key === selectedKey) ?? navigable[0] ?? null);
	const opened = $derived(openKey === null ? null : (entries.find((e) => e.item.key === openKey) ?? null));
	/** With the panel open the list narrows: icon filters with counters and two-line rows. */
	const narrow = $derived(opened !== null);
	/** Repos with something in the Inbox, with how many items each has. */
	const repos = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const e of inbox?.view.entries ?? []) counts.set(e.item.repository, (counts.get(e.item.repository) ?? 0) + 1);
		return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
	});
	/** Caught up: without filters, nothing left asks for action («Seguimiento» is shown apart). */
	const caughtUp = $derived(
		inbox !== null && groupFilter === null && !unreadOnly && repoFilter === null && text.trim() === '' && inbox.view.entries.every((e) => e.item.group === 'following')
	);
	/** Nexus task for an item; for a PR, the one of the issue it closes (the actual work). */
	const taskOf = (item: InboxItem): Task | null => {
		if (item.number === null) return null;
		const own = tasksByKey.get(item.key.toLowerCase()) ?? null;
		if (own !== null || item.pullRequest === null) return own;
		for (const linked of item.pullRequest.linkedIssues) {
			const task = tasksByKey.get(linked.key.toLowerCase());
			if (task !== undefined) return task;
		}
		return null;
	};
	/** Issues a PR closes, with their Nexus task if there is one. */
	const linkedOf = (item: InboxItem) =>
		(item.pullRequest?.linkedIssues ?? []).map((l) => ({ ...l, taskId: tasksByKey.get(l.key.toLowerCase())?.id.value ?? null }));

	/** Opens the linked issue: its Nexus detail if it is a task; otherwise on GitHub. */
	async function openLinked(linked: { url: string; taskId: string | null }) {
		if (linked.taskId !== null) {
			openKey = null;
			await openTask(linked.taskId);
			return;
		}
		const app = await nexus();
		if (app.isErr()) return;
		const opened = await app.value.links.open.execute(linked.url);
		if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
	}

	function navigate(change: { view?: ViewMode; group?: InboxGroup | null; unread?: boolean; repo?: string | null; snoozed?: boolean }) {
		const params = new URLSearchParams(page.url.search);
		const set = (key: string, value: string | null) => (value === null ? params.delete(key) : params.set(key, value));
		if (change.view !== undefined) set('view', change.view === 'list' ? 'list' : null);
		if (change.group !== undefined) set('group', change.group);
		if (change.unread !== undefined) set('unread', change.unread ? '1' : null);
		if (change.repo !== undefined) set('repo', change.repo);
		if (change.snoozed !== undefined) set('snoozed', change.snoozed ? '1' : null);
		const query = params.toString();
		void goto(`/github${query === '' ? '' : `?${query}`}`, { replace: true });
	}

	function select(key: string) {
		selectedKey = key;
		void tick().then(() => document.querySelector(`[data-testid="gh-row"][data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' }));
	}

	function move(offset: number) {
		if (navigable.length === 0) return;
		const index = selected === null ? -1 : navigable.indexOf(selected);
		const next = navigable[Math.min(Math.max(index + offset, 0), navigable.length - 1)];
		if (next === undefined) return;
		select(next.item.key);
		if (openKey !== null) void openDetail(next);
	}

	async function openDetail(entry: InboxEntry) {
		select(entry.item.key);
		openKey = entry.item.key;
		if (entry.unread) await triage([entry.item.key], { kind: 'read' });
	}

	/** `?item=<key>` (a click on a notification) opens that item, whatever was filtered or folded. It leaves the URL so that it can be asked for again. */
	$effect(() => {
		const key = page.url.searchParams.get('item');
		const entry = inbox?.view.entries.find((e) => e.item.key === key);
		if (key === null || inbox === null) return;
		untrack(() => {
			text = '';
			collapsedGroups = new Set();
			collapsedRepos = new Set();
			void goto('/github', { replace: true });
			if (entry !== undefined) void openDetail(entry);
		});
	});

	/** After removing the selected item (done, snooze, mute), the selection moves to the next one. */
	function nextAfter(keys: readonly string[]): string | null {
		const index = selected === null ? -1 : navigable.indexOf(selected);
		const rest = navigable.filter((e) => !keys.includes(e.item.key));
		return (rest[Math.min(Math.max(index, 0), rest.length - 1)] ?? null)?.item.key ?? null;
	}

	async function remove(keys: readonly string[], action: 'done' | 'mute') {
		const next = nextAfter(keys);
		await triage(keys, { kind: action });
		selectedKey = next;
		if (openKey !== null && keys.includes(openKey)) openKey = next;
	}

	type Scope = 'repository' | 'group';
	const keysOf = (list: readonly InboxEntry[]) => list.map((e) => e.item.key);
	const inScope = ({ group, repository }: InboxItem, scope: Scope) => entries.filter((e) => e.item.group === group && (scope === 'group' || e.item.repository === repository));

	function readScope(item: InboxItem, scope: Scope) {
		const list = inScope(item, scope);
		if (list.some((e) => e.unread)) {
			void markRead(list);
			return;
		}
		const group = GROUP_INFO[item.group].title;
		const message = scope === 'group' ? t('githubInbox.toasts.groupNothingUnread', { group }) : t('githubInbox.toasts.nothingUnread', { repo: item.repository, group });
		showToast({ kind: 'info', message, action: null });
	}

	const markRead = (list: readonly InboxEntry[]) => triage(list.filter((e) => e.unread).map((e) => e.item.key), { kind: 'read' });

	function toggled<T>(set: ReadonlySet<T>, key: T): ReadonlySet<T> {
		const next = new Set(set);
		if (!next.delete(key)) next.add(key);
		return next;
	}

	async function snooze(at: number) {
		const keys = snoozeFor ?? [];
		snoozeFor = null;
		customDay = null;
		const next = nextAfter(keys);
		await triage(keys, { kind: 'snooze', untilEpochMs: at });
		selectedKey = next;
		if (openKey !== null && keys.includes(openKey)) openKey = next;
	}

	function snoozeCustom() {
		const minutes = parseClock(customTime);
		if (customDay === null || minutes === null) return;
		const [y, m, d] = customDay.split('-').map(Number);
		const at = new Date(y!, m! - 1, d!, Math.floor(minutes / 60), minutes % 60).getTime();
		if (at <= Date.now()) {
			showToast({ kind: 'error', message: t('githubInbox.toasts.pickFuture'), action: null });
			return;
		}
		void snooze(at);
	}

	async function unsnooze(entry: InboxEntry) {
		await triage([entry.item.key], { kind: 'unsnooze' });
		showToast({ kind: 'info', message: t('githubInbox.toasts.backInInbox', { title: entry.item.title }), action: null });
	}

	async function openOnGitHub(item: InboxItem) {
		const app = await nexus();
		if (app.isErr()) return;
		const opened = await app.value.links.open.execute(item.url);
		if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
	}

	async function planToday(item: InboxItem) {
		const task = taskOf(item);
		if (task === null) {
			showToast({ kind: 'info', message: t('githubInbox.toasts.planOnlyTasks'), action: null });
			return;
		}
		const failure = await planForDay([task.id.value], null);
		showToast(failure === null ? { kind: 'info', message: t('githubInbox.toasts.planned', { title: task.title.value }), action: null } : { kind: 'error', message: errorMessage(failure), action: null });
	}

	async function startTimer(item: InboxItem) {
		const task = taskOf(item);
		if (task === null) {
			showToast({ kind: 'info', message: t('githubInbox.toasts.timerOnlyTasks'), action: null });
			return;
		}
		const failure = await toggleTaskTimer(task.id.value);
		if (failure !== null) showToast({ kind: 'error', message: errorMessage(failure), action: null });
	}

	const withSelected = (run: (entry: InboxEntry) => void) => () => {
		if (selected !== null) run(selected);
	};

	const SHORTCUTS: Record<string, () => void> = {
		j: () => move(1),
		arrowdown: () => move(1),
		k: () => move(-1),
		arrowup: () => move(-1),
		enter: withSelected((e) => void openDetail(e)),
		o: withSelected((e) => void openOnGitHub(e.item)),
		e: withSelected((e) => void remove([e.item.key], 'done')),
		'shift+e': withSelected((e) => void remove(keysOf(inScope(e.item, 'repository')), 'done')),
		'alt+e': withSelected((e) => void remove(keysOf(inScope(e.item, 'group')), 'done')),
		s: withSelected((e) => (snoozeFor = [e.item.key])),
		m: withSelected((e) => void remove([e.item.key], 'mute')),
		'shift+u': withSelected((e) => readScope(e.item, 'repository')),
		'alt+u': withSelected((e) => readScope(e.item, 'group')),
		u: withSelected((e) => void triage([e.item.key], { kind: e.unread ? 'read' : 'unread' })),
		p: withSelected((e) => void planToday(e.item)),
		i: withSelected((e) => {
			const linked = linkedOf(e.item)[0];
			if (linked !== undefined) void openLinked(linked);
		}),
		'ctrl+enter': withSelected((e) => void startTimer(e.item)),
		'/': () => {
			searchOpen = true;
			void tick().then(() => searchInput?.focus());
		},
		r: () => {
			if (opened !== null) drawer?.reply();
			else void refreshGitHubInbox();
		},
		escape: () => {
			if (openKey !== null) openKey = null;
			else if (showSnoozed) navigate({ snoozed: false });
			else if (text !== '') text = '';
		},
		v: () => {
			pendingV = true;
			setTimeout(() => (pendingV = false), 1200);
		}
	};

	function onKeydown(event: KeyboardEvent) {
		if (searchId !== null) return;
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		if (snoozeFor !== null) {
			if (event.key === 'Escape') {
				event.preventDefault();
				snoozeFor = null;
				customDay = null;
				return;
			}
			const options = snoozeOptions(new Date());
			const digit = /^[1-4]$/.test(event.key) && !isTyping(event.target) ? Number(event.key) : null;
			const option = digit === null ? undefined : options[digit - 1];
			if (option !== undefined) {
				event.preventDefault();
				if (option.at === null) customDay = new Date().toISOString().slice(0, 10);
				else void snooze(option.at);
			}
			return;
		}
		if (pendingV && !event.ctrlKey && !event.altKey && ['g', 'l'].includes(event.key.toLowerCase())) {
			pendingV = false;
			event.preventDefault();
			navigate({ view: event.key.toLowerCase() === 'l' ? 'list' : 'grouped' });
			return;
		}
		const digit = /^[1-4]$/.test(event.key) && !event.ctrlKey && !event.altKey && !isTyping(event.target) ? Number(event.key) : null;
		if (digit !== null) {
			event.preventDefault();
			const group = INBOX_GROUPS[digit - 1]!;
			navigate({ group: groupFilter === group ? null : group });
			return;
		}
		if (event.key === 'Enter' && !event.ctrlKey && event.target instanceof HTMLElement && event.target.closest('a, button, input, textarea, select') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	const TONE_CLASS: Record<ReasonTone, string> = {
		accent: 'bg-accent-bg text-accent',
		err: 'bg-err-bg text-err',
		warn: 'bg-warn-bg text-warn',
		ok: 'bg-ok-bg text-ok',
		neutral: 'bg-hover text-text-2'
	};
	const GROUP_TONE: Record<InboxGroup, string> = { asks: 'var(--nx-accent)', my_prs: 'var(--nx-warn)', waiting: 'var(--nx-text-3)', following: 'var(--nx-text-3)' };
	const GROUP_ICON = { asks: AtSign, my_prs: GitPullRequest, waiting: Clock, following: Eye } as const;

	function iconOf(item: InboxItem) {
		if (item.group === 'asks') return item.reason.kind === 'review_requested' ? Eye : item.reason.kind === 'mentioned' ? AtSign : User;
		if (item.kind === 'release') return Tag;
		if (item.kind === 'issue') return MessageSquare;
		if (item.pullRequest?.state === 'merged') return GitMerge;
		return item.pullRequest?.draft ? GitPullRequestDraft : GitPullRequest;
	}
	function toneOf(item: InboxItem): string {
		if (item.group === 'asks') return 'var(--nx-accent)';
		if (item.kind === 'release') return PR_STATE_TONE.merged;
		if (item.kind === 'issue') return 'var(--nx-text-3)';
		if (item.pullRequest?.state === 'merged') return PR_STATE_TONE.merged;
		if (item.pullRequest?.draft) return PR_STATE_TONE.draft;
		return item.pullRequest?.review === 'pending' ? PR_STATE_TONE.in_review : PR_STATE_TONE.open;
	}
	const REVIEW = {
		pending: { label: t('githubInbox.page.review.pending'), icon: Eye, cls: 'text-text-3' },
		changes_requested: { label: t('githubInbox.page.review.changesRequested'), icon: CircleX, cls: 'text-err' },
		conflict: { label: t('githubInbox.page.review.conflict'), icon: TriangleAlert, cls: 'text-err' },
		approved: { label: t('githubInbox.page.review.approved'), icon: CircleCheck, cls: 'text-ok' }
	} as const;

	const subtitle = $derived(
		inbox === null
			? ''
			: t('githubInbox.page.subtitle', inbox.view.entries.length, inbox.view.unread, inbox.view.urgent)
	);
	const chip = (active: boolean) =>
		`inline-flex h-[26px] items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] ${active ? 'border-accent/40 bg-accent-bg font-medium text-accent' : 'border-border-strong bg-surface text-text-2 hover:text-text'}`;
	const segment = (active: boolean) =>
		`inline-flex h-[22px] items-center gap-1.5 rounded-md border px-2 text-[12.5px] ${active ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}`;
	const smallButton = 'nx-btn nx-btn-secondary nx-btn-sm';
	const iconButton = 'nx-icon-btn nx-icon-btn-sm';
	const headerButton = 'inline-flex h-6 flex-none items-center gap-1.5 rounded-md px-2 text-xs text-text-2 hover:bg-hover hover:text-text';
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet actions(entry: InboxEntry, full: boolean)}
	<span class="flex flex-none items-center gap-0.5" data-testid="gh-row-actions">
		<button type="button" class={iconButton} aria-label={t('githubInbox.actions.open')} data-tip={t('githubInbox.actions.open')} onclick={() => openOnGitHub(entry.item)} data-testid="gh-open"><ArrowUpRight size={15} strokeWidth={1.75} /></button>
		<button type="button" class={iconButton} aria-label={t('githubInbox.actions.done')} data-tip={t('githubInbox.actions.done')} onclick={() => remove([entry.item.key], 'done')} data-testid="gh-done"><Check size={15} strokeWidth={1.75} /></button>
		<button type="button" class={iconButton} aria-label={t('githubInbox.actions.snooze')} data-tip={t('githubInbox.actions.snooze')} onclick={() => (snoozeFor = [entry.item.key])} data-testid="gh-snooze"><Clock size={15} strokeWidth={1.75} /></button>
		<button type="button" class={iconButton} aria-label={t('githubInbox.actions.mute')} data-tip={t('githubInbox.actions.mute')} onclick={() => remove([entry.item.key], 'mute')} data-testid="gh-mute"><BellOff size={15} strokeWidth={1.75} /></button>
		{#if full}
			<button type="button" class={iconButton} aria-label={t('githubInbox.actions.plan')} data-tip={t('githubInbox.actions.plan')} onclick={() => planToday(entry.item)} data-testid="gh-plan"><Sun size={15} strokeWidth={1.75} /></button>
			<button type="button" class={iconButton} aria-label={t('githubInbox.actions.timer')} data-tip={t('githubInbox.actions.timer')} onclick={() => startTimer(entry.item)} data-testid="gh-timer"><Play size={15} strokeWidth={1.75} /></button>
		{/if}
	</span>
{/snippet}

{#snippet linkedChip(item: InboxItem)}
	{#each linkedOf(item).slice(0, 1) as linked (linked.key)}
		<button
			type="button"
			class="num inline-flex h-[18px] flex-none items-center gap-1 rounded-sm border border-border px-1.5 text-[11px] text-text-2 hover:border-border-strong hover:text-text"
			data-tip={t('githubInbox.page.linkedTip', { key: linked.key, title: linked.title, action: linked.taskId === null ? t('githubInbox.page.linkedOpenOnGitHub') : t('githubInbox.page.linkedOpenTask') })}
			onclick={() => openLinked(linked)}
			data-testid="gh-linked"
			data-key={linked.key}>→ {linked.key}</button
		>
	{/each}
{/snippet}

{#snippet prState(item: InboxItem)}
	{#if item.pullRequest?.checks}
		{const c = $derived(item.pullRequest.checks)}
		<span class="num inline-flex items-center gap-1 text-[11px] {c.state === 'success' ? 'text-ok' : c.state === 'failure' ? 'text-err' : 'text-warn'}" data-tip={t('githubInbox.page.checks', { passed: c.passed, total: c.total })} data-testid="gh-checks"
			>{#if c.state === 'success'}<CircleCheck size={14} strokeWidth={1.75} aria-hidden="true" />{:else if c.state === 'failure'}<CircleX size={14} strokeWidth={1.75} aria-hidden="true" />{:else}<Circle size={14} strokeWidth={1.75} aria-hidden="true" />{/if}{c.passed}/{c.total}</span
		>
	{/if}
	{#if item.pullRequest?.review}
		{const r = $derived(REVIEW[item.pullRequest.review])}
		<span class="inline-flex items-center gap-1 text-[11px] font-medium {r.cls}" data-testid="gh-review"><r.icon size={13} strokeWidth={1.75} aria-hidden="true" />{r.label}</span>
	{/if}
{/snippet}

{#snippet row(entry: InboxEntry, dense: boolean, showGroup: boolean)}
	{const item = $derived(entry.item)}
	{const isSelected = $derived(selected?.item.key === item.key)}
	{const reason = $derived(reasonChip(item, now))}
	{const Icon = $derived(iconOf(item))}
	<li
		class="group flex items-center border-b border-border {narrow ? 'h-[52px] gap-2.5 pr-3 pl-2' : dense ? 'h-[34px] gap-2.5 pr-2.5 pl-2' : 'min-h-14 gap-3 py-2 pr-3 pl-2'} {isSelected
			? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]'
			: 'hover:bg-hover'} {offline ? 'opacity-[.62]' : ''}"
		data-testid="gh-row"
		data-key={item.key}
		data-group={item.group}
		data-unread={entry.unread}
		data-urgent={entry.urgent}
		data-selected={isSelected}
		data-narrow={narrow}
		onclick={(e) => {
			if ((e.target as HTMLElement).closest('button') === null) void openDetail(entry);
		}}
		role="presentation"
	>
		<span class="flex w-1.5 flex-none justify-center">{#if entry.unread}<span class="size-1.5 rounded-full bg-accent-solid" data-testid="gh-unread-dot"></span>{/if}</span>
		{#if narrow}
			<span class="inline-flex size-7 flex-none items-center justify-center rounded-md" style="background: color-mix(in srgb, {toneOf(item)} 13%, transparent)"
				><Icon size={15} strokeWidth={1.75} style="color: {toneOf(item)}" aria-hidden="true" /></span
			>
			<div class="flex min-w-0 flex-1 flex-col gap-[3px]">
				<span class="truncate text-[13px] {entry.unread ? 'font-semibold text-text' : 'text-text-2'}" data-testid="gh-title">{item.title}</span>
				<div class="flex min-w-0 items-center gap-2 whitespace-nowrap">
					<span class="num flex-none text-[11px] text-text-3">{refOf(item)}</span>
					<span class="inline-flex h-[18px] min-w-0 items-center truncate rounded-sm px-1.5 text-[11px] font-medium {TONE_CLASS[reason.tone]}" data-testid="gh-reason">{reason.text}</span>
					{#if entry.queued}<span class="inline-flex flex-none text-info" data-tip={t('githubInbox.page.queued')} data-testid="gh-queued"><RefreshCw size={12} strokeWidth={1.75} /></span>{/if}
				</div>
			</div>
			{#if item.pullRequest?.checks}
				{const c = $derived(item.pullRequest.checks)}
				<span class="flex-none {c.state === 'success' ? 'text-ok' : c.state === 'failure' ? 'text-err' : 'text-warn'}" data-tip={t('githubInbox.page.checks', { passed: c.passed, total: c.total })} data-testid="gh-checks"
					>{#if c.state === 'success'}<CircleCheck size={14} strokeWidth={1.75} />{:else if c.state === 'failure'}<CircleX size={14} strokeWidth={1.75} />{:else}<Circle size={14} strokeWidth={1.75} />{/if}</span
				>
			{/if}
			<span class="num w-10 flex-none text-right text-[11.5px] text-text-3">{age(item.atEpochMs, now)}</span>
		{:else if dense}
			{#if showGroup}
				{const n = $derived(GROUP_INFO[item.group].number)}
				<span
					class="num inline-flex size-4 flex-none items-center justify-center rounded-sm text-[10px] font-semibold {n === 1 ? 'bg-accent-solid text-on-accent' : n === 2 ? 'bg-warn-bg text-warn' : 'bg-hover text-text-2'}"
					data-tip={GROUP_INFO[item.group].title}>{n}</span
				>
			{/if}
			<Icon size={16} strokeWidth={1.9} class="flex-none" style="color: {toneOf(item)}" aria-hidden="true" />
			<span class="num w-32 flex-none truncate text-[11.5px] text-text-3">{refOf(item)}</span>
			<span class="min-w-0 flex-1 truncate text-[13px] {entry.unread ? 'font-semibold text-text' : 'text-text-2'}" data-testid="gh-title">{item.title}</span>
			<span class="inline-flex h-[18px] flex-none items-center rounded-sm px-1.5 text-[11px] font-medium {TONE_CLASS[reason.tone]}" data-testid="gh-reason">{reason.text}</span>
			{@render linkedChip(item)}
			<span class="flex w-[132px] flex-none items-center gap-2">{@render prState(item)}</span>
			<span class="flex w-[176px] flex-none justify-end">
				{#if isSelected}{@render actions(entry, true)}{:else}<span class="truncate text-[11.5px] text-text-3 group-hover:hidden">{item.actor === null ? '' : `@${item.actor} · `}{age(item.atEpochMs, now)}</span><span class="hidden group-hover:flex">{@render actions(entry, true)}</span>{/if}
			</span>
		{:else}
			<span class="inline-flex size-8 flex-none items-center justify-center rounded-md" style="background: color-mix(in srgb, {toneOf(item)} 13%, transparent)"
				><Icon size={17} strokeWidth={1.75} style="color: {toneOf(item)}" aria-hidden="true" /></span
			>
			<div class="flex min-w-0 flex-1 flex-col gap-[5px]">
				<div class="flex min-w-0 items-baseline gap-2">
					<span class="truncate text-[13.5px] {entry.unread ? 'font-semibold text-text' : 'text-text-2'}" data-testid="gh-title">{item.title}</span>
					<span class="num flex-none text-[11.5px] text-text-3">{item.kind === 'release' ? refOf(item) : `${item.repository}#${item.number}`}</span>
				</div>
				<div class="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
					<span class="font-mono text-[10.5px] font-medium text-text-3">{item.kind === 'pull_request' ? t('githubInbox.kinds.pullRequest') : item.kind === 'issue' ? t('githubInbox.kinds.issue') : t('githubInbox.kinds.release')}</span>
					<span class="inline-flex h-[18px] items-center rounded-sm px-1.5 text-[11px] font-medium {TONE_CLASS[reason.tone]}" data-testid="gh-reason">{reason.text}</span>
					{@render linkedChip(item)}
					{#if entry.queued}<span class="inline-flex h-[18px] items-center gap-1 rounded-sm bg-info-bg px-1.5 text-[11px] text-info" data-testid="gh-queued"><RefreshCw size={12} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.page.queued')}</span>{/if}
					<span class="text-[11.5px] text-text-3">{item.actor === null ? '' : `@${item.actor} · `}{age(item.atEpochMs, now)}</span>
					{@render prState(item)}
				</div>
			</div>
			<span class="flex flex-none justify-end">
				{#if isSelected}{@render actions(entry, false)}{:else}<span class="num text-[11.5px] text-text-3 group-hover:hidden">{age(item.atEpochMs, now)}</span><span class="hidden group-hover:flex">{@render actions(entry, false)}</span>{/if}
			</span>
		{/if}
	</li>
{/snippet}

{#if searchId !== null}
	{#if savedSearch !== null}
		{#key savedSearch.id}<SavedSearchView search={savedSearch} />{/key}
	{:else if savedSearches !== null}
		<p class="m-8 text-[13px] text-text-2" data-testid="gh-search-missing">{t('githubInbox.page.searchMissing')}</p>
	{/if}
{:else}
<main class="relative flex h-full flex-col">
	<header class="flex-none border-b border-border">
		<div class="flex items-start gap-3 px-5 pt-4 pb-2.5">
			<div class="flex min-w-0 flex-1 flex-col gap-0.5">
				<h1 class="flex items-center gap-2 text-xl font-semibold tracking-[-0.015em]"><Bell size={19} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.page.title')}</h1>
				<p class="text-xs text-text-3" data-testid="gh-subtitle">
					{#if inbox !== null && inbox.view.entries.length === 0 && inbox.fetchedAtEpochMs !== null}
						{t('githubInbox.page.lastCheck', { time: formatTime(inbox.fetchedAtEpochMs) })}{inbox.view.snoozed.count > 0 ? t('githubInbox.page.snoozedSuffix', { count: inbox.view.snoozed.count }) : ''}
					{:else}{subtitle}{/if}
				</p>
			</div>
			{#if githubInbox.connected}
				<button
					type="button"
					class={narrow ? 'nx-icon-btn border border-border-strong' : 'nx-btn nx-btn-secondary'}
					aria-label={t('githubInbox.page.refresh')}
					data-tip={t('githubInbox.page.refreshTip')}
					disabled={githubInbox.refreshing}
					onclick={() => refreshGitHubInbox()}
					data-testid="gh-refresh"
					data-refreshing={githubInbox.refreshing}
					><RefreshCw size={14} strokeWidth={1.75} class={githubInbox.refreshing ? 'animate-spin' : ''} aria-hidden="true" />{#if !narrow}{#if inbox !== null && inbox.fetchedAtEpochMs !== null}<span class="num" data-testid="gh-refreshed-at">{formatTime(inbox.fetchedAtEpochMs)}</span>{:else}{t('githubInbox.page.refresh')}{/if} <Kbd keys={['R']} />{/if}</button
				>
			{/if}
			<a
				href="/settings/inbox"
				class={narrow ? 'nx-icon-btn border border-border-strong' : 'nx-btn nx-btn-secondary'}
				aria-label={t('githubInbox.page.configure')}
				data-tip={t('githubInbox.page.configureTip')}
				data-testid="gh-configure"><SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.configure')}{/if}</a
			>
			<button
				type="button"
				class={narrow ? 'nx-icon-btn border border-border-strong' : 'nx-btn nx-btn-secondary'}
				aria-label={t('githubInbox.page.doneAll')}
				data-tip={t('githubInbox.page.doneAllTip')}
				disabled={entries.length === 0}
				onclick={() => remove(entries.map((e) => e.item.key), 'done')}
				data-testid="gh-done-all"><Check size={14} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.doneAll')}{/if}</button
			>
		</div>
		<div class="flex flex-wrap items-center gap-2 px-5 pb-3">
			<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="radiogroup" aria-label={t('githubInbox.page.view')}>
				<button type="button" role="radio" aria-checked={view === 'grouped'} class={segment(view === 'grouped')} data-tip={t('githubInbox.page.groupedTip')} onclick={() => navigate({ view: 'grouped' })} data-testid="gh-view-grouped"
					><List size={13} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.page.grouped')} <span class="font-mono text-[10px] text-text-3">V G</span></button
				>
				<button type="button" role="radio" aria-checked={view === 'list'} class={segment(view === 'list')} data-tip={t('githubInbox.page.listTip')} onclick={() => navigate({ view: 'list' })} data-testid="gh-view-list"
					><AlignJustify size={13} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.page.list')} <span class="font-mono text-[10px] text-text-3">V L</span></button
				>
			</div>
			<span class="h-[18px] w-px bg-border"></span>
			<button type="button" class={chip(groupFilter === null)} data-tip={t('githubInbox.page.allTip')} onclick={() => navigate({ group: null })} data-testid="gh-filter-all"
				>{t('githubInbox.page.all')} <span class="num text-[11px] opacity-85">{inbox?.view.entries.length ?? 0}</span></button
			>
			{#each INBOX_GROUPS as group (group)}
				{const GIcon = $derived(GROUP_ICON[group])}
				<button
					type="button"
					class="{chip(groupFilter === group)} {narrow ? 'px-2' : ''}"
					aria-label={GROUP_INFO[group].title}
					data-tip={t('githubInbox.page.groupTip', { group: GROUP_INFO[group].title, number: GROUP_INFO[group].number })}
					onclick={() => navigate({ group: groupFilter === group ? null : group })}
					data-testid="gh-filter"
					data-group={group}
					>{#if narrow}<GIcon size={13} strokeWidth={1.75} aria-hidden="true" />{:else}{GROUP_INFO[group].chip}{/if} <span class="num text-[11px] opacity-85">{inbox?.view.counts[group] ?? 0}</span></button
				>
			{/each}
			<span class="flex-1"></span>
			<div class="relative">
				<button
					type="button"
					class="{narrow ? `${chip(repoFilter !== null)} px-[7px]` : chip(repoFilter !== null)}"
					aria-label={t('githubInbox.page.repoFilter')}
					aria-expanded={repoMenu}
					data-tip={repoFilter === null ? t('githubInbox.page.repoFilter') : t('githubInbox.page.repoFilterActiveTip', { repo: repoFilter })}
					onclick={() => (repoMenu = !repoMenu)}
					data-testid="gh-repo"><FolderGit2 size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.repoLabel', { repo: repoFilter ?? t('githubInbox.page.repoAll') })}{/if}</button
				>
				{#if repoMenu}
					<div class="fixed inset-0 z-40" role="presentation" onclick={() => (repoMenu = false)}></div>
					<div class="absolute top-8 right-0 z-50 w-[260px] rounded-lg border border-border-strong bg-elevated p-1 text-[12.5px] shadow-1" role="menu" aria-label={t('githubInbox.page.repos')} data-testid="gh-repo-menu">
						<button type="button" role="menuitem" class="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left hover:bg-active {repoFilter === null ? 'font-medium' : ''}" data-tip={t('githubInbox.page.allReposTip')} onclick={() => ((repoMenu = false), navigate({ repo: null }))} data-testid="gh-repo-option" data-repo=""
							><span class="flex-1">{t('githubInbox.page.allRepos')}</span><span class="num text-text-3">{inbox?.view.entries.length ?? 0}</span></button
						>
						{#each repos as [repo, count] (repo)}
							<button type="button" role="menuitem" class="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left hover:bg-active {repoFilter === repo ? 'font-medium' : ''}" data-tip={t('githubInbox.page.onlyRepoTip', { repo })} onclick={() => ((repoMenu = false), navigate({ repo }))} data-testid="gh-repo-option" data-repo={repo}
								><span class="num min-w-0 flex-1 truncate">{repo}</span><span class="num text-text-3">{count}</span></button
							>
						{/each}
					</div>
				{/if}
			</div>
			<button type="button" class="{chip(unreadOnly)} {narrow ? 'px-[7px]' : ''}" aria-label={t('githubInbox.page.unreadOnly')} data-tip={t('githubInbox.page.unreadOnlyTip')} onclick={() => navigate({ unread: !unreadOnly })} data-testid="gh-unread-only"
				><Eye size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.unreadOnly')}{/if}</button
			>
			{#if narrow && !searchOpen && text === ''}
				<button type="button" class="{chip(false)} px-[7px]" aria-label={t('githubInbox.page.searchOpen')} data-tip={t('githubInbox.page.searchOpen')} onclick={() => ((searchOpen = true), void tick().then(() => searchInput?.focus()))} data-testid="gh-search-open"
					><Search size={13} strokeWidth={1.75} /></button
				>
			{:else}
				<label class="flex h-7 {narrow ? 'w-[150px]' : 'w-[190px]'} items-center gap-1.5 rounded-md border border-control bg-surface px-2 text-text-3 focus-within:border-accent">
					<Search size={13} strokeWidth={1.75} aria-hidden="true" />
					<input
						bind:this={searchInput}
						bind:value={text}
						onblur={() => (searchOpen = false)}
						placeholder={t('githubInbox.page.searchPlaceholder')}
						aria-label={t('githubInbox.page.searchLabel')}
						class="min-w-0 flex-1 bg-transparent text-[12.5px] text-text outline-none placeholder:text-text-3"
						data-testid="gh-search"
					/>
					{#if !narrow}<Kbd keys={['/']} />{/if}
				</label>
			{/if}
		</div>
	</header>

	{#if githubInbox.error !== null && inbox !== null && inbox.fetchedAtEpochMs !== null}
		<div class="mx-5 mt-2.5 flex items-center gap-3 rounded-lg bg-err-bg px-3.5 py-2.5 text-[12.5px]" role="alert" data-testid="gh-error">
			<WifiOff size={18} strokeWidth={1.75} class="flex-none text-err" aria-hidden="true" />
			<div class="flex min-w-0 flex-1 flex-col">
				<span class="font-semibold text-err">{offline ? t('githubInbox.page.offlineTitle') : t('githubInbox.page.failedTitle')}</span>
				<span class="text-text-2"
					>{offline
						? t('githubInbox.page.offlineBody', { time: formatTime(inbox.fetchedAtEpochMs) })
						: t('githubInbox.page.failedBody', { error: errorMessage(githubInbox.error), time: formatTime(inbox.fetchedAtEpochMs) })}</span
				>
			</div>
			{#if githubInbox.retryAt !== null}<span class="text-xs text-text-2">{t('githubInbox.page.retryIn', { seconds: Math.max(0, Math.round((githubInbox.retryAt - now) / 1000)) })}</span>{/if}
			<button type="button" class={smallButton} data-tip={t('githubInbox.page.retryTip')} onclick={() => refreshGitHubInbox()} data-testid="gh-retry"><RefreshCw size={13} strokeWidth={1.75} aria-hidden="true" />{t('common.retry')} <Kbd keys={['r']} /></button>
		</div>
	{/if}
	{#if inbox !== null && !inbox.notificationsAvailable}
		<p class="mx-5 mt-2.5 rounded-lg bg-hover px-3.5 py-2 text-xs text-text-2" data-testid="gh-no-notifications">
			{t('githubInbox.page.noNotifications')} <span class="font-mono">{t('githubInbox.page.notificationsScope')}</span> {t('githubInbox.page.noNotificationsEnd')}
		</p>
	{/if}

	<div class="min-h-0 flex-1 overflow-auto pb-12" data-testid="gh-list" data-view={view}>
		{#if !githubInbox.connected && (inbox === null || inbox.fetchedAtEpochMs === null) && !githubInbox.refreshing}
			<div class="mx-auto mt-16 flex max-w-[420px] flex-col items-center gap-2.5 text-center" data-testid="gh-not-connected">
				<Bell size={28} strokeWidth={1.5} class="text-text-3" aria-hidden="true" />
				<p class="text-[13px] text-text-2">{t('githubInbox.page.notConnected')}</p>
				<a href="/settings/cuenta" class="{smallButton} h-7 px-2.5 text-[13px]" data-tip={t('githubInbox.page.goToSettingsTip')}>{t('githubInbox.page.goToSettings')}</a>
			</div>
		{:else if inbox === null || (inbox.fetchedAtEpochMs === null && githubInbox.error === null)}
			<div data-testid="gh-loading">
				{#each [['asks', 4], ['my_prs', 3], ['waiting', 3]] as [group, rows] (group)}
					{const g = $derived(group as InboxGroup)}
					{const GIcon = $derived(GROUP_ICON[g])}
					<div class="flex h-10 items-center gap-2.5 border-y border-border bg-bg px-3.5">
						<ChevronDown size={14} strokeWidth={1.75} class="text-text-3" aria-hidden="true" />
						<span class="inline-flex size-[22px] items-center justify-center rounded-[5px]" style="background: color-mix(in srgb, {GROUP_TONE[g]} 14%, transparent)"><GIcon size={14} strokeWidth={1.75} style="color: {GROUP_TONE[g]}" aria-hidden="true" /></span>
						<span class="text-[13px] font-semibold">{GROUP_INFO[g].title}</span>
						<span class="nx-skeleton h-3.5 w-[18px] rounded-full"></span>
					</div>
					{#each Array.from({ length: Number(rows) }, (_, i) => i) as i (i)}
						<div class="flex h-14 items-center gap-3 border-b border-border pr-3 pl-5">
							<div class="nx-skeleton size-8 rounded-md"></div>
							<div class="flex flex-1 flex-col gap-2"><div class="nx-skeleton h-3" style="width: {[57, 70, 49, 62][i % 4]}%"></div><div class="nx-skeleton h-2.5 w-[110px]"></div></div>
							<div class="nx-skeleton h-2.5 w-8"></div>
						</div>
					{/each}
				{/each}
			</div>
		{:else if showSnoozed}
			<section data-testid="gh-snoozed">
				<div class="flex h-10 items-center gap-2.5 border-y border-border bg-bg px-3.5">
					<span class="inline-flex size-[22px] items-center justify-center rounded-[5px] bg-hover"><Clock size={14} strokeWidth={1.75} class="text-text-2" aria-hidden="true" /></span>
					<h2 class="text-[13px] font-semibold">{t('githubInbox.page.snoozedTitle')}</h2>
					<span class="num inline-flex h-[18px] min-w-5 items-center justify-center rounded-full bg-hover px-1.5 text-[11px] font-semibold text-text-2">{inbox.view.snoozed.entries.length}</span>
					<span class="text-xs text-text-3">{t('githubInbox.page.snoozedSubtitle')}</span>
					<span class="flex-1"></span>
					<button type="button" class="nx-btn nx-btn-ghost nx-btn-sm" data-tip={t('githubInbox.page.backToInboxTip')} onclick={() => navigate({ snoozed: false })} data-testid="gh-snoozed-back"><X size={13} strokeWidth={1.75} aria-hidden="true" />{t('common.close')}</button>
				</div>
				<ul>
					{#each inbox.view.snoozed.entries as { entry, untilEpochMs } (entry.item.key)}
						{const SIcon = $derived(iconOf(entry.item))}
						<li class="flex h-[52px] items-center gap-2.5 border-b border-border pr-3 pl-4" data-testid="gh-snoozed-row" data-key={entry.item.key}>
							<span class="inline-flex size-7 flex-none items-center justify-center rounded-md" style="background: color-mix(in srgb, {toneOf(entry.item)} 13%, transparent)"
								><SIcon size={15} strokeWidth={1.75} style="color: {toneOf(entry.item)}" aria-hidden="true" /></span
							>
							<div class="flex min-w-0 flex-1 flex-col gap-[3px]">
								<span class="truncate text-[13px] text-text-2">{entry.item.title}</span>
								<span class="num text-[11px] text-text-3">{refOf(entry.item)}</span>
							</div>
							<span class="flex-none text-xs text-text-3" data-testid="gh-snoozed-until">{t('githubInbox.snooze.returns', { when: returnsAt(untilEpochMs, new Date(now)) })}</span>
							<button type="button" class="nx-btn nx-btn-secondary nx-btn-sm" data-tip={t('githubInbox.page.unsnoozeTip')} onclick={() => unsnooze(entry)} data-testid="gh-unsnooze"
								><Undo2 size={13} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.page.unsnooze')}</button
							>
						</li>
					{:else}
						<li class="mt-12 text-center text-[13px] text-text-2" data-testid="gh-snoozed-empty">{t('githubInbox.page.snoozedEmpty')}</li>
					{/each}
				</ul>
			</section>
		{:else if caughtUp && (view === 'grouped' || inbox.view.entries.length === 0)}
			<div class="mx-auto mt-16 flex max-w-[420px] flex-col items-center gap-2.5 text-center" data-testid="gh-empty">
				<span class="inline-flex size-14 items-center justify-center rounded-full bg-ok-bg"><Check size={28} strokeWidth={1.75} class="text-ok" aria-hidden="true" /></span>
				<p class="text-lg font-semibold">{t('githubInbox.page.caughtUp')}</p>
				<p class="text-[13px] text-text-2">{t('githubInbox.page.caughtUpBody')}{inbox.view.doneToday > 0 ? t('githubInbox.page.doneToday', inbox.view.doneToday) : ''}</p>
				<div class="mt-1 flex gap-2">
					{#if inbox.view.counts.following > 0}
						<button type="button" class="nx-btn nx-btn-secondary" data-tip={t('githubInbox.page.seeFollowingTip')} onclick={() => navigate({ group: 'following' })} data-testid="gh-see-following"
							><Eye size={14} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.page.seeFollowing')} <span class="num text-text-3">{inbox.view.counts.following}</span></button
						>
					{/if}
					<a href="/settings/inbox" class="nx-btn nx-btn-secondary" data-tip={t('githubInbox.page.configureFollowTip')}><SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />{t('githubInbox.page.configure')}</a>
				</div>
				{#if inbox.view.snoozed.count > 0 && inbox.view.snoozed.nextEpochMs !== null}
					<div class="mt-2 flex items-center gap-2.5 rounded-lg border border-border bg-elevated px-3.5 py-2.5 text-[12.5px] text-text-2" data-testid="gh-snoozed-note">
						<Clock size={16} strokeWidth={1.75} aria-hidden="true" /><span
							><strong class="font-semibold text-text">{inbox.view.snoozed.count}</strong> {t('githubInbox.page.snoozedReturn', inbox.view.snoozed.count)} {returnsAt(inbox.view.snoozed.nextEpochMs, new Date(now))}</span
						>
						<button type="button" class="nx-btn nx-btn-ghost nx-btn-sm" data-tip={t('githubInbox.page.seeSnoozedTip')} onclick={() => navigate({ snoozed: true })} data-testid="gh-see-snoozed">{t('githubInbox.page.seeSnoozed')}</button>
					</div>
				{/if}
			</div>
		{:else if entries.length === 0}
			<p class="mt-16 text-center text-[13px] text-text-2" data-testid="gh-filtered-empty">{t('githubInbox.page.filteredEmpty')}</p>
		{:else if view === 'list'}
			<ul data-testid="gh-dense">
				{#each entries as entry (entry.item.key)}{@render row(entry, true, true)}{/each}
			</ul>
		{:else}
			{#each grouped as { group, entries: list, unread, repositories } (group)}
				{const GIcon = $derived(GROUP_ICON[group])}
				{const folded = $derived(collapsedGroups.has(group))}
				{const groupSelected = $derived(selected?.item.group === group)}
				<section data-testid="gh-group" data-group={group}>
					<div class="flex h-10 items-center gap-2.5 border-y border-border bg-bg px-3.5">
						<button
							type="button"
							class="inline-flex size-5 items-center justify-center rounded-sm text-text-3 hover:bg-hover"
							aria-label={folded ? t('githubInbox.page.expandGroup', { group: GROUP_INFO[group].title }) : t('githubInbox.page.collapseGroup', { group: GROUP_INFO[group].title })}
							aria-expanded={!folded}
							data-tip={folded ? t('githubInbox.page.expandGroupTip') : t('githubInbox.page.collapseGroupTip')}
							onclick={() => (collapsedGroups = toggled(collapsedGroups, group))}
							data-testid="gh-group-toggle"><ChevronDown size={14} strokeWidth={1.75} class={folded ? '-rotate-90' : ''} /></button
						>
						<span class="inline-flex size-[22px] items-center justify-center rounded-[5px]" style="background: color-mix(in srgb, {GROUP_TONE[group]} 14%, transparent)"><GIcon size={14} strokeWidth={1.75} style="color: {GROUP_TONE[group]}" aria-hidden="true" /></span>
						<h2 class="text-[13px] font-semibold" data-testid="gh-group-title">{GROUP_INFO[group].title}</h2>
						<span class="num inline-flex h-[18px] min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold {group === 'asks' && list.some((e) => e.urgent) ? 'bg-accent-solid text-on-accent' : 'bg-hover text-text-2'}" data-testid="gh-group-count">{list.length}</span>
						<span class="text-xs text-text-3">{GROUP_INFO[group].subtitle}</span>
						<span class="flex-1"></span>
						{#if unread > 0}
							<button type="button" class={headerButton} data-tip={t('githubInbox.page.groupReadTip')} aria-label={t('githubInbox.page.groupReadTip')} onclick={() => markRead(list)} data-testid="gh-group-read"
								><MailOpen size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.groupRead')}{#if groupSelected}<Kbd keys={['Alt', 'U']} />{/if}{/if}</button
							>
						{/if}
						<button type="button" class={headerButton} data-tip={t('githubInbox.page.groupDoneTip')} aria-label={t('githubInbox.page.groupDoneTip')} onclick={() => remove(list.map((e) => e.item.key), 'done')} data-testid="gh-group-done"
							><Check size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.groupDone')}{#if groupSelected}<Kbd keys={['Alt', 'E']} />{/if}{/if}</button
						>
					</div>
					{#if !folded}
						{#each repositories as repo (repo.repository)}
							{const key = $derived(repoKey(group, repo.repository))}
							{const repoFolded = $derived(collapsedRepos.has(key))}
							{const repoSelected = $derived(selected?.item.group === group && selected.item.repository === repo.repository)}
							<section data-testid="gh-repo-group" data-repo={repo.repository}>
								<div class="flex h-8 items-center gap-2 border-b border-border bg-bg/60 pr-3.5 pl-[42px]">
									<button
										type="button"
										class="inline-flex size-5 flex-none items-center justify-center rounded-sm text-text-3 hover:bg-hover"
										aria-label={repoFolded ? t('githubInbox.page.expandGroup', { group: repo.repository }) : t('githubInbox.page.collapseGroup', { group: repo.repository })}
										aria-expanded={!repoFolded}
										data-tip={repoFolded ? t('githubInbox.page.expandRepoTip') : t('githubInbox.page.collapseRepoTip')}
										onclick={() => (collapsedRepos = toggled(collapsedRepos, key))}
										data-testid="gh-repo-group-toggle"><ChevronDown size={13} strokeWidth={1.75} class={repoFolded ? '-rotate-90' : ''} /></button
									>
									<h3 class="num min-w-0 truncate text-[12px] font-medium text-text-2" data-testid="gh-repo-group-title">{repo.repository}</h3>
									<span class="num flex-none text-[11px] text-text-3" data-testid="gh-repo-group-count">{repo.entries.length}</span>
									{#if repo.unread > 0}<span class="num flex-none text-[11px] text-accent" data-testid="gh-repo-group-unread">{t('githubInbox.page.repoUnread', { count: repo.unread })}</span>{/if}
									<span class="flex-1"></span>
									{#if repo.unread > 0}
										<button
											type="button"
											class={headerButton}
											aria-label={t('githubInbox.page.repoReadTip', { repo: repo.repository })}
											data-tip={t('githubInbox.page.repoReadTip', { repo: repo.repository })}
											onclick={() => markRead(repo.entries)}
											data-testid="gh-repo-group-read"
											><MailOpen size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.groupRead')}{#if repoSelected}<Kbd keys={['Shift', 'U']} />{/if}{/if}</button
										>
									{/if}
									<button
										type="button"
										class={headerButton}
										aria-label={t('githubInbox.page.repoDoneTip', { repo: repo.repository })}
										data-tip={t('githubInbox.page.repoDoneTip', { repo: repo.repository })}
										onclick={() => remove(repo.entries.map((e) => e.item.key), 'done')}
										data-testid="gh-repo-group-done"><Check size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}{t('githubInbox.page.repoDone')}{#if repoSelected}<Kbd keys={['Shift', 'E']} />{/if}{/if}</button
									>
								</div>
								{#if !repoFolded}<ul>{#each repo.entries as entry (entry.item.key)}{@render row(entry, false, false)}{/each}</ul>{/if}
							</section>
						{/each}
					{/if}
				</section>
			{/each}
		{/if}
	</div>

	<footer class="absolute inset-x-0 bottom-0 flex h-[34px] items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['j', 'k']} /> {t('githubInbox.hints.move')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['↵']} /> {t('githubInbox.hints.detail')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['o']} /> {t('githubInbox.hints.openOnGitHub')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['e']} /> {t('githubInbox.hints.done')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['u']} /> {t('githubInbox.hints.read')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Shift', 'e', 'u']} /> {t('githubInbox.hints.repository')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Alt', 'e', 'u']} /> {t('githubInbox.hints.group')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['s']} /> {t('githubInbox.hints.snooze')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['m']} /> {t('githubInbox.hints.mute')}</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['p']} /> {t('githubInbox.hints.planToday')}</span>
	</footer>

	{#if snoozeFor !== null}
		<div class="fixed inset-0 z-50" role="presentation" onclick={() => ((snoozeFor = null), (customDay = null))}></div>
		<div class="nx-palette-in fixed top-1/3 left-1/2 z-50 w-[260px] -translate-x-1/2 rounded-lg border border-border-strong bg-elevated p-1 text-[12.5px] shadow-1" role="menu" aria-label={t('githubInbox.snooze.menu')} data-testid="gh-snooze-menu">
			{#if customDay === null}
				{#each snoozeOptions(new Date(now)) as option, i (option.label)}
					<button
						type="button"
						role="menuitem"
						class="flex h-7 w-full items-center rounded-[5px] px-2 text-left hover:bg-active"
						data-tip={option.at === null ? t('githubInbox.snooze.pickTip') : t('githubInbox.snooze.returns', { when: option.label.toLowerCase() })}
						onclick={() => (option.at === null ? (customDay = new Date().toISOString().slice(0, 10)) : snooze(option.at))}
						data-testid="gh-snooze-option"
						><span class="flex-1">{option.label}</span><Kbd keys={[String(i + 1)]} /></button
					>
				{/each}
			{:else}
				<form
					class="flex flex-col gap-2 p-2"
					onsubmit={(e) => {
						e.preventDefault();
						snoozeCustom();
					}}
				>
					<DatePicker value={customDay} testId="gh-snooze-day" onpick={(d) => (customDay = d)} />
					<input bind:value={customTime} aria-label={t('githubInbox.snooze.time')} placeholder="09:00" class="num h-7 rounded-md border border-border-strong bg-surface px-2 text-text" data-testid="gh-snooze-time" />
					<button type="submit" class="nx-btn nx-btn-primary justify-center" data-tip={t('githubInbox.snooze.applyTip')} data-testid="gh-snooze-apply">{t('githubInbox.snooze.apply')}</button>
				</form>
			{/if}
		</div>
	{/if}
</main>

{#if opened !== null}
	<GitHubItemDrawer
		bind:this={drawer}
		entry={opened}
		position={navigable.indexOf(opened)}
		total={navigable.length}
		taskId={taskOf(opened.item)?.id.value ?? null}
		linked={linkedOf(opened.item)}
		onopenlinked={openLinked}
		{now}
		onclose={() => (openKey = null)}
		onstep={move}
		ondone={() => remove([opened.item.key], 'done')}
		onsnooze={() => (snoozeFor = [opened.item.key])}
		onmute={() => remove([opened.item.key], 'mute')}
		onopen={() => openOnGitHub(opened.item)}
		onplan={() => planToday(opened.item)}
		ontimer={() => startTimer(opened.item)}
	/>
{/if}
{/if}
