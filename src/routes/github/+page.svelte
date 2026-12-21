<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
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
	import { GROUP_INFO, reasonChip, refOf, returnsAt, snoozeOptions, type ReasonTone } from '#ui/github-inbox-format';
	import { PR_STATE_TONE } from '#ui/tones';
	import Kbd from '#ui/components/Kbd.svelte';
	import DatePicker from '#ui/components/DatePicker.svelte';
	import GitHubItemDrawer from '#ui/components/GitHubItemDrawer.svelte';
	import SavedSearchView from '#ui/components/SavedSearchView.svelte';
	import type { SavedSearch } from '#core/application/ports/github-inbox';

	/**
	 * Inbox de GitHub: lo que te piden, tus PRs que necesitan algo, lo que
	 * espera y lo que sigues. Triaje con el teclado (j/k, e, s, m) y detalle en
	 * un panel a la derecha. La copia descargada se ve también sin red.
	 */
	type ViewMode = 'grouped' | 'list';
	const view = $derived<ViewMode>(page.url.searchParams.get('view') === 'list' ? 'list' : 'grouped');
	const groupFilter = $derived<InboxGroup | null>(INBOX_GROUPS.find((g) => g === page.url.searchParams.get('group')) ?? null);
	const unreadOnly = $derived(page.url.searchParams.get('unread') === '1');
	/** `?repo=owner/name` deja solo ese repositorio; `?snoozed=1` enseña los pospuestos. */
	const repoFilter = $derived(page.url.searchParams.get('repo'));
	const showSnoozed = $derived(page.url.searchParams.get('snoozed') === '1');
	let repoMenu = $state(false);
	/** Con el panel abierto la búsqueda es un icono; se despliega al pulsarlo o con /. */
	let searchOpen = $state(false);
	let text = $state('');
	let selectedKey = $state<string | null>(null);
	let openKey = $state<string | null>(null);
	let collapsedGroups = $state<ReadonlySet<InboxGroup>>(new Set());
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
	/** Con `?search=<id>` se ve esa búsqueda guardada en vez del Inbox. */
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

	// Tareas de Nexus por issue: «Planificar hoy» y «Cronometrar» solo valen para lo que ya es tarea.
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
	/** En orden de pantalla: lo de los grupos plegados no se recorre con j/k. */
	const navigable = $derived(view === 'grouped' ? entries.filter((e) => !collapsedGroups.has(e.item.group)) : entries);
	const selected = $derived(navigable.find((e) => e.item.key === selectedKey) ?? navigable[0] ?? null);
	const opened = $derived(openKey === null ? null : (entries.find((e) => e.item.key === openKey) ?? null));
	/** Con el panel abierto la lista se estrecha: filtros en iconos con contador y filas de dos líneas. */
	const narrow = $derived(opened !== null);
	/** Repos con algo en el Inbox, con cuántos elementos tiene cada uno. */
	const repos = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const e of inbox?.view.entries ?? []) counts.set(e.item.repository, (counts.get(e.item.repository) ?? 0) + 1);
		return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
	});
	/** Al día: sin filtros, no queda nada que pida acción (lo de «Seguimiento» se ve aparte). */
	const caughtUp = $derived(
		inbox !== null && groupFilter === null && !unreadOnly && repoFilter === null && text.trim() === '' && inbox.view.entries.every((e) => e.item.group === 'following')
	);
	/** Tarea de Nexus de un elemento; en una PR, la de la issue que cierra (lo que hay que hacer). */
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
	/** Issues que cierra una PR, con su tarea de Nexus si la hay. */
	const linkedOf = (item: InboxItem) =>
		(item.pullRequest?.linkedIssues ?? []).map((l) => ({ ...l, taskId: tasksByKey.get(l.key.toLowerCase())?.id.value ?? null }));

	/** Abre la issue vinculada: su detalle en Nexus si es tarea; si no, en GitHub. */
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

	/** Tras quitar el seleccionado (hecho, posponer, silenciar), la selección pasa al siguiente. */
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
			showToast({ kind: 'error', message: 'Elige una fecha y hora en el futuro', action: null });
			return;
		}
		void snooze(at);
	}

	async function unsnooze(entry: InboxEntry) {
		await triage([entry.item.key], { kind: 'unsnooze' });
		showToast({ kind: 'info', message: `«${entry.item.title}» vuelve al Inbox`, action: null });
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
			showToast({ kind: 'info', message: 'Solo se puede planificar lo que ya es una tarea de Nexus: importa su Project en Ajustes', action: null });
			return;
		}
		const failure = await planForDay([task.id.value], null);
		showToast(failure === null ? { kind: 'info', message: `«${task.title.value}» en el plan de hoy`, action: null } : { kind: 'error', message: errorMessage(failure), action: null });
	}

	async function startTimer(item: InboxItem) {
		const task = taskOf(item);
		if (task === null) {
			showToast({ kind: 'info', message: 'Solo se puede cronometrar lo que ya es una tarea de Nexus', action: null });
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
		'shift+e': withSelected((e) => void remove(entries.filter((x) => x.item.group === e.item.group).map((x) => x.item.key), 'done')),
		E: withSelected((e) => void remove(entries.filter((x) => x.item.group === e.item.group).map((x) => x.item.key), 'done')),
		s: withSelected((e) => (snoozeFor = [e.item.key])),
		m: withSelected((e) => void remove([e.item.key], 'mute')),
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
			else if (githubInbox.error !== null) void refreshGitHubInbox();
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
		pending: { label: 'Review pendiente', icon: Eye, cls: 'text-text-3' },
		changes_requested: { label: 'Cambios pedidos', icon: CircleX, cls: 'text-err' },
		conflict: { label: 'Conflicto', icon: TriangleAlert, cls: 'text-err' },
		approved: { label: 'Aprobada', icon: CircleCheck, cls: 'text-ok' }
	} as const;

	const grouped = $derived(INBOX_GROUPS.map((g) => ({ group: g, entries: entries.filter((e) => e.item.group === g) })).filter((g) => groupFilter === null || g.group === groupFilter));
	const subtitle = $derived(
		inbox === null
			? ''
			: `${inbox.view.entries.length} elementos · ${inbox.view.unread} sin leer · ${inbox.view.urgent} ${inbox.view.urgent === 1 ? 'urgente' : 'urgentes'}`
	);
	const chip = (active: boolean) =>
		`inline-flex h-[26px] items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] ${active ? 'border-accent/40 bg-accent-bg font-medium text-accent' : 'border-border-strong bg-surface text-text-2 hover:text-text'}`;
	const segment = (active: boolean) =>
		`inline-flex h-[22px] items-center gap-1.5 rounded-md border px-2 text-[12.5px] ${active ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}`;
	const smallButton = 'nx-btn nx-btn-secondary nx-btn-sm';
	const iconButton = 'nx-icon-btn nx-icon-btn-sm';
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet actions(entry: InboxEntry, full: boolean)}
	<span class="flex flex-none items-center gap-0.5" data-testid="gh-row-actions">
		<button type="button" class={iconButton} aria-label="Abrir en GitHub (o)" data-tip="Abrir en GitHub (o)" onclick={() => openOnGitHub(entry.item)} data-testid="gh-open"><ArrowUpRight size={15} strokeWidth={1.75} /></button>
		<button type="button" class={iconButton} aria-label="Marcar como hecho (e)" data-tip="Marcar como hecho (e)" onclick={() => remove([entry.item.key], 'done')} data-testid="gh-done"><Check size={15} strokeWidth={1.75} /></button>
		<button type="button" class={iconButton} aria-label="Posponer (s)" data-tip="Posponer (s)" onclick={() => (snoozeFor = [entry.item.key])} data-testid="gh-snooze"><Clock size={15} strokeWidth={1.75} /></button>
		<button type="button" class={iconButton} aria-label="Silenciar hilo (m)" data-tip="Silenciar hilo (m)" onclick={() => remove([entry.item.key], 'mute')} data-testid="gh-mute"><BellOff size={15} strokeWidth={1.75} /></button>
		{#if full}
			<button type="button" class={iconButton} aria-label="Planificar hoy (p)" data-tip="Planificar hoy (p)" onclick={() => planToday(entry.item)} data-testid="gh-plan"><Sun size={15} strokeWidth={1.75} /></button>
			<button type="button" class={iconButton} aria-label="Cronometrar (Ctrl ↵)" data-tip="Cronometrar (Ctrl ↵)" onclick={() => startTimer(entry.item)} data-testid="gh-timer"><Play size={15} strokeWidth={1.75} /></button>
		{/if}
	</span>
{/snippet}

{#snippet linkedChip(item: InboxItem)}
	{#each linkedOf(item).slice(0, 1) as linked (linked.key)}
		<button
			type="button"
			class="num inline-flex h-[18px] flex-none items-center gap-1 rounded-sm border border-border px-1.5 text-[11px] text-text-2 hover:border-border-strong hover:text-text"
			data-tip="Cierra {linked.key} · {linked.title}. {linked.taskId === null ? 'Abrirla en GitHub' : 'Abrir su tarea en Nexus'}"
			onclick={() => openLinked(linked)}
			data-testid="gh-linked"
			data-key={linked.key}>→ {linked.key}</button
		>
	{/each}
{/snippet}

{#snippet prState(item: InboxItem)}
	{#if item.pullRequest?.checks}
		{@const c = item.pullRequest.checks}
		<span class="num inline-flex items-center gap-1 text-[11px] {c.state === 'success' ? 'text-ok' : c.state === 'failure' ? 'text-err' : 'text-warn'}" data-tip="{c.passed}/{c.total} checks" data-testid="gh-checks"
			>{#if c.state === 'success'}<CircleCheck size={14} strokeWidth={1.75} aria-hidden="true" />{:else if c.state === 'failure'}<CircleX size={14} strokeWidth={1.75} aria-hidden="true" />{:else}<Circle size={14} strokeWidth={1.75} aria-hidden="true" />{/if}{c.passed}/{c.total}</span
		>
	{/if}
	{#if item.pullRequest?.review}
		{@const r = REVIEW[item.pullRequest.review]}
		<span class="inline-flex items-center gap-1 text-[11px] font-medium {r.cls}" data-testid="gh-review"><r.icon size={13} strokeWidth={1.75} aria-hidden="true" />{r.label}</span>
	{/if}
{/snippet}

{#snippet row(entry: InboxEntry, dense: boolean, showGroup: boolean)}
	{@const item = entry.item}
	{@const isSelected = selected?.item.key === item.key}
	{@const reason = reasonChip(item, now)}
	{@const Icon = iconOf(item)}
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
					{#if entry.queued}<span class="inline-flex flex-none text-info" data-tip="En cola · se enviará al reconectar" data-testid="gh-queued"><RefreshCw size={12} strokeWidth={1.75} /></span>{/if}
				</div>
			</div>
			{#if item.pullRequest?.checks}
				{@const c = item.pullRequest.checks}
				<span class="flex-none {c.state === 'success' ? 'text-ok' : c.state === 'failure' ? 'text-err' : 'text-warn'}" data-tip="{c.passed}/{c.total} checks" data-testid="gh-checks"
					>{#if c.state === 'success'}<CircleCheck size={14} strokeWidth={1.75} />{:else if c.state === 'failure'}<CircleX size={14} strokeWidth={1.75} />{:else}<Circle size={14} strokeWidth={1.75} />{/if}</span
				>
			{/if}
			<span class="num w-10 flex-none text-right text-[11.5px] text-text-3">{age(item.atEpochMs, now)}</span>
		{:else if dense}
			{#if showGroup}
				{@const n = GROUP_INFO[item.group].number}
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
					<span class="font-mono text-[10.5px] font-medium text-text-3">{item.kind === 'pull_request' ? 'PR' : item.kind === 'issue' ? 'Issue' : 'Release'}</span>
					<span class="inline-flex h-[18px] items-center rounded-sm px-1.5 text-[11px] font-medium {TONE_CLASS[reason.tone]}" data-testid="gh-reason">{reason.text}</span>
					{@render linkedChip(item)}
					{#if entry.queued}<span class="inline-flex h-[18px] items-center gap-1 rounded-sm bg-info-bg px-1.5 text-[11px] text-info" data-testid="gh-queued"><RefreshCw size={12} strokeWidth={1.75} aria-hidden="true" />En cola · se enviará al reconectar</span>{/if}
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
		<p class="m-8 text-[13px] text-text-2" data-testid="gh-search-missing">Esa búsqueda guardada ya no existe.</p>
	{/if}
{:else}
<main class="relative flex h-full flex-col">
	<header class="flex-none border-b border-border">
		<div class="flex items-start gap-3 px-5 pt-4 pb-2.5">
			<div class="flex min-w-0 flex-1 flex-col gap-0.5">
				<h1 class="flex items-center gap-2 text-xl font-semibold tracking-[-0.015em]"><Bell size={19} strokeWidth={1.75} aria-hidden="true" />Inbox de GitHub</h1>
				<p class="text-xs text-text-3" data-testid="gh-subtitle">
					{#if inbox !== null && inbox.view.entries.length === 0 && inbox.fetchedAtEpochMs !== null}
						Última comprobación a las {formatTime(inbox.fetchedAtEpochMs)}{inbox.view.snoozed.count > 0 ? ` · ${inbox.view.snoozed.count} pospuestos` : ''}
					{:else}{subtitle}{/if}
				</p>
			</div>
			<a
				href="/settings/inbox"
				class={narrow ? 'nx-icon-btn border border-border-strong' : 'nx-btn nx-btn-secondary'}
				aria-label="Configurar qué seguir"
				data-tip="Configurar qué seguir: los repos, cuánto ruido quieres y los avisos"
				data-testid="gh-configure"><SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}Configurar qué seguir{/if}</a
			>
			<button
				type="button"
				class={narrow ? 'nx-icon-btn border border-border-strong' : 'nx-btn nx-btn-secondary'}
				aria-label="Marcar todo como hecho"
				data-tip="Marcar como hecho todo lo que se ve (Shift E marca el grupo del seleccionado)"
				disabled={entries.length === 0}
				onclick={() => remove(entries.map((e) => e.item.key), 'done')}
				data-testid="gh-done-all"><Check size={14} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}Marcar todo como hecho <Kbd keys={['Shift', 'E']} />{/if}</button
			>
		</div>
		<div class="flex flex-wrap items-center gap-2 px-5 pb-3">
			<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="radiogroup" aria-label="Vista">
				<button type="button" role="radio" aria-checked={view === 'grouped'} class={segment(view === 'grouped')} data-tip="Agrupada por motivo (V G)" onclick={() => navigate({ view: 'grouped' })} data-testid="gh-view-grouped"
					><List size={13} strokeWidth={1.75} aria-hidden="true" />Agrupada <span class="font-mono text-[10px] text-text-3">V G</span></button
				>
				<button type="button" role="radio" aria-checked={view === 'list'} class={segment(view === 'list')} data-tip="Lista densa, una línea por elemento (V L)" onclick={() => navigate({ view: 'list' })} data-testid="gh-view-list"
					><AlignJustify size={13} strokeWidth={1.75} aria-hidden="true" />Lista <span class="font-mono text-[10px] text-text-3">V L</span></button
				>
			</div>
			<span class="h-[18px] w-px bg-border"></span>
			<button type="button" class={chip(groupFilter === null)} data-tip="Ver todos los grupos" onclick={() => navigate({ group: null })} data-testid="gh-filter-all"
				>Todo <span class="num text-[11px] opacity-85">{inbox?.view.entries.length ?? 0}</span></button
			>
			{#each INBOX_GROUPS as group (group)}
				{@const GIcon = GROUP_ICON[group]}
				<button
					type="button"
					class="{chip(groupFilter === group)} {narrow ? 'px-2' : ''}"
					aria-label={GROUP_INFO[group].title}
					data-tip="Ver solo «{GROUP_INFO[group].title}» ({GROUP_INFO[group].number})"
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
					aria-label="Filtrar por repositorio"
					aria-expanded={repoMenu}
					data-tip={repoFilter === null ? 'Filtrar por repositorio' : `Solo ${repoFilter}: elegir otro o quitar el filtro`}
					onclick={() => (repoMenu = !repoMenu)}
					data-testid="gh-repo"><FolderGit2 size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}Repo: {repoFilter ?? 'todos'}{/if}</button
				>
				{#if repoMenu}
					<div class="fixed inset-0 z-40" role="presentation" onclick={() => (repoMenu = false)}></div>
					<div class="absolute top-8 right-0 z-50 w-[260px] rounded-lg border border-border-strong bg-elevated p-1 text-[12.5px] shadow-1" role="menu" aria-label="Repositorios" data-testid="gh-repo-menu">
						<button type="button" role="menuitem" class="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left hover:bg-active {repoFilter === null ? 'font-medium' : ''}" data-tip="Ver todos los repositorios" onclick={() => ((repoMenu = false), navigate({ repo: null }))} data-testid="gh-repo-option" data-repo=""
							><span class="flex-1">Todos</span><span class="num text-text-3">{inbox?.view.entries.length ?? 0}</span></button
						>
						{#each repos as [repo, count] (repo)}
							<button type="button" role="menuitem" class="flex h-7 w-full items-center gap-2 rounded-[5px] px-2 text-left hover:bg-active {repoFilter === repo ? 'font-medium' : ''}" data-tip="Ver solo {repo}" onclick={() => ((repoMenu = false), navigate({ repo }))} data-testid="gh-repo-option" data-repo={repo}
								><span class="num min-w-0 flex-1 truncate">{repo}</span><span class="num text-text-3">{count}</span></button
							>
						{/each}
					</div>
				{/if}
			</div>
			<button type="button" class="{chip(unreadOnly)} {narrow ? 'px-[7px]' : ''}" aria-label="Solo sin leer" data-tip="Ver solo lo que no has leído" onclick={() => navigate({ unread: !unreadOnly })} data-testid="gh-unread-only"
				><Eye size={13} strokeWidth={1.75} aria-hidden="true" />{#if !narrow}Solo sin leer{/if}</button
			>
			{#if narrow && !searchOpen && text === ''}
				<button type="button" class="{chip(false)} px-[7px]" aria-label="Buscar en el Inbox (/)" data-tip="Buscar en el Inbox (/)" onclick={() => ((searchOpen = true), void tick().then(() => searchInput?.focus()))} data-testid="gh-search-open"
					><Search size={13} strokeWidth={1.75} /></button
				>
			{:else}
				<label class="flex h-7 {narrow ? 'w-[150px]' : 'w-[190px]'} items-center gap-1.5 rounded-md border border-control bg-surface px-2 text-text-3 focus-within:border-accent">
					<Search size={13} strokeWidth={1.75} aria-hidden="true" />
					<input
						bind:this={searchInput}
						bind:value={text}
						onblur={() => (searchOpen = false)}
						placeholder="Buscar en el inbox…"
						aria-label="Buscar en el inbox"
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
				<span class="font-semibold text-err">{offline ? 'Sin conexión con GitHub' : 'No se pudo actualizar el Inbox'}</span>
				<span class="text-text-2"
					>{offline
						? `Muestro la copia de las ${formatTime(inbox.fetchedAtEpochMs)}. Hecho, posponer y silenciar se enviarán al reconectar; abrir en GitHub y comentar necesitan red.`
						: `${errorMessage(githubInbox.error)}. Muestro la copia de las ${formatTime(inbox.fetchedAtEpochMs)}.`}</span
				>
			</div>
			{#if githubInbox.retryAt !== null}<span class="text-xs text-text-2">reintento en {Math.max(0, Math.round((githubInbox.retryAt - now) / 1000))} s</span>{/if}
			<button type="button" class={smallButton} data-tip="Volver a pedir el Inbox a GitHub ahora (r)" onclick={() => refreshGitHubInbox()} data-testid="gh-retry"><RefreshCw size={13} strokeWidth={1.75} aria-hidden="true" />Reintentar <Kbd keys={['r']} /></button>
		</div>
	{/if}
	{#if inbox !== null && !inbox.notificationsAvailable}
		<p class="mx-5 mt-2.5 rounded-lg bg-hover px-3.5 py-2 text-xs text-text-2" data-testid="gh-no-notifications">
			Tu token no puede leer las notificaciones de GitHub, así que no salen los hilos que sigues ni se marcan como hechos allí. Con un token clásico con el permiso <span class="font-mono">notifications</span> aparecerían.
		</p>
	{/if}

	<div class="min-h-0 flex-1 overflow-auto pb-12" data-testid="gh-list" data-view={view}>
		{#if !githubInbox.connected && (inbox === null || inbox.fetchedAtEpochMs === null) && !githubInbox.refreshing}
			<div class="mx-auto mt-16 flex max-w-[420px] flex-col items-center gap-2.5 text-center" data-testid="gh-not-connected">
				<Bell size={28} strokeWidth={1.5} class="text-text-3" aria-hidden="true" />
				<p class="text-[13px] text-text-2">Conecta tu cuenta de GitHub en Ajustes para ver lo que te piden.</p>
				<a href="/settings/cuenta" class="{smallButton} h-7 px-2.5 text-[13px]" data-tip="Ir a Ajustes › Cuenta de GitHub">Ir a Ajustes</a>
			</div>
		{:else if inbox === null || (inbox.fetchedAtEpochMs === null && githubInbox.error === null)}
			<div data-testid="gh-loading">
				{#each [['asks', 4], ['my_prs', 3], ['waiting', 3]] as [group, rows] (group)}
					{@const g = group as InboxGroup}
					{@const GIcon = GROUP_ICON[g]}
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
					<h2 class="text-[13px] font-semibold">Pospuestos</h2>
					<span class="num inline-flex h-[18px] min-w-5 items-center justify-center rounded-full bg-hover px-1.5 text-[11px] font-semibold text-text-2">{inbox.view.snoozed.entries.length}</span>
					<span class="text-xs text-text-3">Vuelven solos a su hora</span>
					<span class="flex-1"></span>
					<button type="button" class="nx-btn nx-btn-ghost nx-btn-sm" data-tip="Volver al Inbox" onclick={() => navigate({ snoozed: false })} data-testid="gh-snoozed-back"><X size={13} strokeWidth={1.75} aria-hidden="true" />Cerrar</button>
				</div>
				<ul>
					{#each inbox.view.snoozed.entries as { entry, untilEpochMs } (entry.item.key)}
						{@const SIcon = iconOf(entry.item)}
						<li class="flex h-[52px] items-center gap-2.5 border-b border-border pr-3 pl-4" data-testid="gh-snoozed-row" data-key={entry.item.key}>
							<span class="inline-flex size-7 flex-none items-center justify-center rounded-md" style="background: color-mix(in srgb, {toneOf(entry.item)} 13%, transparent)"
								><SIcon size={15} strokeWidth={1.75} style="color: {toneOf(entry.item)}" aria-hidden="true" /></span
							>
							<div class="flex min-w-0 flex-1 flex-col gap-[3px]">
								<span class="truncate text-[13px] text-text-2">{entry.item.title}</span>
								<span class="num text-[11px] text-text-3">{refOf(entry.item)}</span>
							</div>
							<span class="flex-none text-xs text-text-3" data-testid="gh-snoozed-until">Vuelve {returnsAt(untilEpochMs, new Date(now))}</span>
							<button type="button" class="nx-btn nx-btn-secondary nx-btn-sm" data-tip="Devolverlo al Inbox ahora, sin esperar a su hora" onclick={() => unsnooze(entry)} data-testid="gh-unsnooze"
								><Undo2 size={13} strokeWidth={1.75} aria-hidden="true" />Devolver ahora</button
							>
						</li>
					{:else}
						<li class="mt-12 text-center text-[13px] text-text-2" data-testid="gh-snoozed-empty">No tienes nada pospuesto.</li>
					{/each}
				</ul>
			</section>
		{:else if caughtUp && (view === 'grouped' || inbox.view.entries.length === 0)}
			<div class="mx-auto mt-16 flex max-w-[420px] flex-col items-center gap-2.5 text-center" data-testid="gh-empty">
				<span class="inline-flex size-14 items-center justify-center rounded-full bg-ok-bg"><Check size={28} strokeWidth={1.75} class="text-ok" aria-hidden="true" /></span>
				<p class="text-lg font-semibold">Estás al día</p>
				<p class="text-[13px] text-text-2">No tienes menciones, reviews ni PRs que pidan tu atención.{inbox.view.doneToday > 0 ? ` Hoy has dejado ${inbox.view.doneToday} ${inbox.view.doneToday === 1 ? 'elemento hecho' : 'elementos hechos'}.` : ''}</p>
				<div class="mt-1 flex gap-2">
					{#if inbox.view.counts.following > 0}
						<button type="button" class="nx-btn nx-btn-secondary" data-tip="Ver los hilos y repos que sigues (4)" onclick={() => navigate({ group: 'following' })} data-testid="gh-see-following"
							><Eye size={14} strokeWidth={1.75} aria-hidden="true" />Ver seguimiento <span class="num text-text-3">{inbox.view.counts.following}</span></button
						>
					{/if}
					<a href="/settings/inbox" class="nx-btn nx-btn-secondary" data-tip="Elegir qué repos sigues y cuánto ruido quieres"><SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />Configurar qué seguir</a>
				</div>
				{#if inbox.view.snoozed.count > 0 && inbox.view.snoozed.nextEpochMs !== null}
					<div class="mt-2 flex items-center gap-2.5 rounded-lg border border-border bg-elevated px-3.5 py-2.5 text-[12.5px] text-text-2" data-testid="gh-snoozed-note">
						<Clock size={16} strokeWidth={1.75} aria-hidden="true" /><span
							><strong class="font-semibold text-text">{inbox.view.snoozed.count}</strong> {inbox.view.snoozed.count === 1 ? 'pospuesto vuelve' : 'pospuestos vuelven'} {returnsAt(inbox.view.snoozed.nextEpochMs, new Date(now))}</span
						>
						<button type="button" class="nx-btn nx-btn-ghost nx-btn-sm" data-tip="Ver lo que has pospuesto y cuándo vuelve" onclick={() => navigate({ snoozed: true })} data-testid="gh-see-snoozed">Ver pospuestos</button>
					</div>
				{/if}
			</div>
		{:else if entries.length === 0}
			<p class="mt-16 text-center text-[13px] text-text-2" data-testid="gh-filtered-empty">Nada con estos filtros.</p>
		{:else if view === 'list'}
			<ul data-testid="gh-dense">
				{#each entries as entry (entry.item.key)}{@render row(entry, true, true)}{/each}
			</ul>
		{:else}
			{#each grouped as { group, entries: list } (group)}
				{#if list.length > 0}
					{@const GIcon = GROUP_ICON[group]}
					{@const folded = collapsedGroups.has(group)}
					<section data-testid="gh-group" data-group={group}>
						<div class="flex h-10 items-center gap-2.5 border-y border-border bg-bg px-3.5">
							<button
								type="button"
								class="inline-flex size-5 items-center justify-center rounded-sm text-text-3 hover:bg-hover"
								aria-label="{folded ? 'Desplegar' : 'Plegar'} {GROUP_INFO[group].title}"
								aria-expanded={!folded}
								data-tip="{folded ? 'Desplegar' : 'Plegar'} el grupo"
								onclick={() => {
									const next = new Set(collapsedGroups);
									if (folded) next.delete(group);
									else next.add(group);
									collapsedGroups = next;
								}}
								data-testid="gh-group-toggle"><ChevronDown size={14} strokeWidth={1.75} class={folded ? '-rotate-90' : ''} /></button
							>
							<span class="inline-flex size-[22px] items-center justify-center rounded-[5px]" style="background: color-mix(in srgb, {GROUP_TONE[group]} 14%, transparent)"><GIcon size={14} strokeWidth={1.75} style="color: {GROUP_TONE[group]}" aria-hidden="true" /></span>
							<h2 class="text-[13px] font-semibold" data-testid="gh-group-title">{GROUP_INFO[group].title}</h2>
							<span class="num inline-flex h-[18px] min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold {group === 'asks' && list.some((e) => e.urgent) ? 'bg-accent-solid text-on-accent' : 'bg-hover text-text-2'}" data-testid="gh-group-count">{list.length}</span>
							<span class="text-xs text-text-3">{GROUP_INFO[group].subtitle}</span>
							<span class="flex-1"></span>
							<button type="button" class="inline-flex h-6 items-center gap-1.5 rounded-md px-2 text-xs text-text-2 hover:bg-hover hover:text-text" data-tip="Marcar como hecho todo el grupo (Shift E)" onclick={() => remove(list.map((e) => e.item.key), 'done')} data-testid="gh-group-done"
								><Check size={13} strokeWidth={1.75} aria-hidden="true" />Todo hecho <Kbd keys={['Shift', 'E']} /></button
							>
						</div>
						{#if !folded}<ul>{#each list as entry (entry.item.key)}{@render row(entry, false, false)}{/each}</ul>{/if}
					</section>
				{/if}
			{/each}
		{/if}
	</div>

	<footer class="absolute inset-x-0 bottom-0 flex h-[34px] items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['j', 'k']} /> mover</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['↵']} /> detalle</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['o']} /> abrir en GitHub</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['e']} /> hecho</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['s']} /> posponer</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['m']} /> silenciar</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['p']} /> planificar hoy</span>
	</footer>

	{#if snoozeFor !== null}
		<div class="fixed inset-0 z-50" role="presentation" onclick={() => ((snoozeFor = null), (customDay = null))}></div>
		<div class="nx-palette-in fixed top-1/3 left-1/2 z-50 w-[260px] -translate-x-1/2 rounded-lg border border-border-strong bg-elevated p-1 text-[12.5px] shadow-1" role="menu" aria-label="Posponer" data-testid="gh-snooze-menu">
			{#if customDay === null}
				{#each snoozeOptions(new Date(now)) as option, i (option.label)}
					<button
						type="button"
						role="menuitem"
						class="flex h-7 w-full items-center rounded-[5px] px-2 text-left hover:bg-active"
						data-tip={option.at === null ? 'Elegir el día y la hora en que vuelve' : `Vuelve ${option.label.toLowerCase()}`}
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
					<input bind:value={customTime} aria-label="Hora" placeholder="09:00" class="num h-7 rounded-md border border-border-strong bg-surface px-2 text-text" data-testid="gh-snooze-time" />
					<button type="submit" class="nx-btn nx-btn-primary justify-center" data-tip="Posponer hasta ese día y hora" data-testid="gh-snooze-apply">Posponer</button>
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
