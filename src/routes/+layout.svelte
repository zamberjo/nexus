<script lang="ts">
	import { settingsSection } from '#ui/settings-sections';
	import { shortcutsHelp } from '#ui/shortcuts-help.svelte';
	import './layout.css';
	import logo from '#lib/assets/nexus-logo.svg';
	import type { LayoutProps } from './$types';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { WifiOff, Bell, Plus, Gauge, Bookmark, Inbox as InboxIcon, X, CalendarDays, KanbanSquare, PanelLeftClose, PanelLeftOpen, Search, Settings, CircleCheck, Download, RefreshCw, TriangleAlert, CalendarRange } from '@lucide/svelte';
	import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
	import type { GitHubConnection } from '#core/application/github/github-connection';
	import { loadDescriptionChanges } from '#ui/description-changes.svelte';
	import { startAutoSync } from '#ui/auto-sync';
	import { syncAllProjects, syncStatus } from '#ui/sync-status.svelte';
	import { loadPreferences } from '#ui/preferences.svelte';
	import { onWindowClose } from '#infrastructure/desktop/app-window';
	import { actionFor, isTyping, shortcutOf } from '#ui/shortcuts';
	import { formatTime } from '#ui/format';
	import { toggleTimer } from '#ui/timer.svelte';
	import { initLanguage } from '#ui/language';
	import { initTheme } from '#ui/theme.svelte';
	import { dataVersion } from '#ui/data-version.svelte';
	import { nexus } from '#ui/nexus';
	import TimerBar from '#ui/components/TimerBar.svelte';
	import CommandPalette from '#ui/components/CommandPalette.svelte';
	import ShortcutsHelp from '#ui/components/ShortcutsHelp.svelte';
	import IdlePrompt from '#ui/components/IdlePrompt.svelte';
	import Tooltip from '#ui/components/Tooltip.svelte';
	import { startIdleWatch } from '#ui/idle-watch.svelte';
	import { startTray } from '#ui/tray.svelte';
	import { unestimatedTasks } from '#ui/unestimated';
	import Kbd from '#ui/components/Kbd.svelte';
	import TaskDrawer from '#ui/components/TaskDrawer.svelte';
	import DeepWork from '#ui/components/DeepWork.svelte';
	import { leaveDeepWork } from '#ui/deep-work.svelte';
	import AboutDialog from '#ui/components/AboutDialog.svelte';
	import { about } from '#ui/about.svelte';
	import UpdateDialog from '#ui/components/UpdateDialog.svelte';
	import { checkForUpdate, updates, UPDATE_CHECK_MS } from '#ui/updates.svelte';
	import { quitApp } from '#infrastructure/desktop/tray';
	import Toaster from '#ui/components/Toaster.svelte';
	import { showToast, undoLast } from '#ui/toasts.svelte';
	import { notifyDataChanged } from '#ui/data-version.svelte';
	import { applyQuery, parseQuery } from '#ui/inbox-query';
	import type { SavedView } from '#core/application/ports/saved-views';
	import type { Inbox } from '#core/application/tasks/inbox';
	import type { SavedSearch } from '#core/application/ports/github-inbox';
	import { INBOX_GROUPS } from '#core/application/github-inbox/inbox-items';
	import { githubInbox, loadGitHubInbox, refreshGitHubInbox, INBOX_REFRESH_MS } from '#ui/github-inbox.svelte';
	import { GROUP_INFO, badge } from '#ui/github-inbox-format';
	import { t } from '#ui/i18n';

	/** On quit, how long to wait for the last sync before closing anyway. */
	const CLOSE_SYNC_TIMEOUT_MS = 4_000;

	let { children }: LayoutProps = $props();
	let paletteOpen = $state(false);
	let collapsed = $state(false);
	let projects = $state<readonly GitHubProjectConfig[]>([]);
	let connection = $state<GitHubConnection | null>(null);
	let savedViews = $state<readonly SavedView[]>([]);
	let inbox = $state<Inbox | null>(null);
	let savedSearches = $state<readonly SavedSearch[]>([]);
	/**
	 * Inbox counter: highlighted with what is urgent (mentions and requested
	 * reviews); with nothing urgent, grey with what you haven't read; at zero, no
	 * counter.
	 */
	const inboxBadge = $derived.by(() => {
		const view = githubInbox.value?.view;
		if (view === undefined) return null;
		if (view.urgent > 0) return { urgent: true, text: badge(view.urgent) };
		return view.unread > 0 ? { urgent: false, text: badge(view.unread) } : null;
	});
	const inboxTip = $derived.by(() => {
		const view = githubInbox.value?.view;
		if (view === undefined || (view.urgent === 0 && view.unread === 0)) return t('shell.nav.githubTip');
		return t('shell.nav.githubCountsTip', view.urgent, view.unread);
	});
	const inboxAria = $derived(githubInbox.value?.view.urgent ? t('shell.nav.githubUrgentAria', { count: githubInbox.value.view.urgent }) : t('shell.nav.github'));
	/** Your unestimated tasks: the sidebar badge. */
	const unestimatedCount = $derived(
		inbox === null ? 0 : unestimatedTasks(inbox.tasks, connection?.status === 'connected' ? connection.account.login : null).length
	);

	/** Quitting the app: stop the timer if the preference says so and push what is left (4 s at most). */
	async function leaveApp() {
		await leaveDeepWork();
		const app = await nexus();
		if (app.isOk()) await app.value.timer.onAppClose.execute();
		await Promise.race([syncAllProjects(), new Promise((resolve) => setTimeout(resolve, CLOSE_SYNC_TIMEOUT_MS))]);
	}

	async function quit() {
		await leaveApp();
		await quitApp();
	}

	// The root is not unmounted on navigation: one scheduler for the whole app.
	onMount(() => {
		void initTheme();
		void initLanguage();
		void loadPreferences();
		// With a tray icon, closing the window only hides it (Rust does that) and the app quits from «Salir».
		const tray = startTray(leaveApp);
		const unlisten = onWindowClose(async () => {
			if ((await tray).available) return 'keep';
			await leaveApp();
			return 'close';
		});
		const stopSync = startAutoSync(syncAllProjects);
		void loadGitHubInbox();
		const stopInbox = startAutoSync(() => refreshGitHubInbox(), INBOX_REFRESH_MS);
		const stopUpdates = startAutoSync(async () => void (await checkForUpdate()), UPDATE_CHECK_MS);
		const stopIdle = startIdleWatch();
		return () => {
			stopSync();
			stopInbox();
			stopIdle();
			stopUpdates();
			void unlisten.then((f) => f());
			void tray.then((t) => t.stop());
		};
	});

	// Sidebar Projects and account; reread when data changes.
	$effect(() => {
		void dataVersion.value;
		void loadDescriptionChanges();
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const configured = await app.value.github.projects.configured.execute();
			if (configured.isOk()) projects = configured.value;
			const state = await app.value.github.connection.execute();
			if (state.isOk()) connection = state.value;
			const searches = await app.value.inbox.searches.list.execute();
			if (searches.isOk()) savedSearches = searches.value;
			const views = await app.value.savedViews.list.execute();
			if (views.isOk()) savedViews = views.value;
			const all = await app.value.tasks.inbox.execute();
			if (all.isOk()) inbox = all.value;
		})();
	});

	/** Global shortcuts; each view handles its own (j/k, x...). */
	const GLOBAL_SHORTCUTS: Record<string, () => void> = {
		'ctrl+k': () => (paletteOpen = !paletteOpen),
		'alt+1': () => void goto('/'),
		'alt+2': () => void goto('/inbox'),
		'alt+3': () => void goto('/kanban'),
		'alt+4': () => void goto('/github'),
		'alt+5': () => void goto('/estimate'),
		'alt+6': () => void goto('/week'),
		'ctrl+,': () => void goto('/settings'),
		'ctrl+.': () => void toggleTimer(),
		'ctrl+b': () => (collapsed = !collapsed),
		'ctrl+z': () => void undoLast(),
		'?': () => (shortcutsHelp.open = !shortcutsHelp.open)
	};

	function onKeydown(event: KeyboardEvent) {
		// In a field, Ctrl+Z is the text's own undo.
		if (shortcutOf(event) === 'ctrl+z' && isTyping(event.target)) return;
		const action = actionFor(GLOBAL_SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	const path = $derived(page.url.pathname);
	const drawerTaskId = $derived(page.url.searchParams.get('task'));
	const currentProject = $derived(page.url.searchParams.get('project'));
	const currentSearch = $derived(path.startsWith('/github') ? page.url.searchParams.get('search') : null);
	const currentGroup = $derived(path.startsWith('/github') ? page.url.searchParams.get('group') : null);
	const currentSaved = $derived(savedViews.find((v) => v.id === page.url.searchParams.get('saved')) ?? null);

	/** Link to a saved view: its view and query, plus `saved` to mark it active. */
	const savedHref = (view: SavedView) => `/inbox?view=${view.layout}&saved=${view.id}${view.query === '' ? '' : `&${view.query}`}`;
	/** Tasks matching a saved view right now. */
	const savedCount = (view: SavedView) =>
		inbox === null ? null : applyQuery(inbox.tasks, parseQuery(view.query), { plannedToday: inbox.plannedToday, trackedMinutes: inbox.trackedMinutes }).length;

	async function deleteView(view: SavedView) {
		const app = await nexus();
		if (app.isErr()) return;
		const removed = await app.value.savedViews.remove.execute(view.id);
		if (removed.isOk()) {
			showToast({ kind: 'info', message: t('shell.nav.viewDeleted', { name: view.name }), action: null });
			notifyDataChanged();
		}
	}
	const crumb = $derived(
		path === '/' || path === ''
			? [t('shell.crumb.today')]
			: path.startsWith('/week')
				? [t('shell.crumb.week')]
			: path.startsWith('/inbox')
				? [t('shell.crumb.inbox'), ...(currentSaved === null ? [] : [currentSaved.name])]
				: path.startsWith('/kanban')
					? [t('shell.crumb.projects'), t('shell.crumb.kanban')]
					: path.startsWith('/github')
						? [t('shell.crumb.github'), ...(currentSearch === null ? [] : [t('shell.crumb.savedSearches'), savedSearches.find((s) => s.id === currentSearch)?.name ?? ''])]
					: path.startsWith('/settings')
						? [t('shell.crumb.settings'), ...[settingsSection(path.split('/')[2])?.title].filter((title): title is NonNullable<typeof title> => title !== undefined)]
						: path.startsWith('/tasks')
							? [t('shell.crumb.task')]
							: []
	);

	const navItem = (active: boolean) =>
		`flex h-7 items-center gap-2 rounded-md px-2 ${active ? 'bg-active text-text font-medium' : 'text-text-2 hover:bg-hover hover:text-text'}`;
</script>

<svelte:head>
	<link rel="icon" href={logo} />
	<title>{t('shell.appName')}</title>
</svelte:head>

<svelte:window onkeydown={onKeydown} />

<div class="flex h-screen min-w-[1024px] overflow-hidden bg-bg text-text">
	<aside
		class="flex h-full flex-none flex-col gap-0.5 px-2 pb-2 {collapsed ? 'w-[52px]' : 'w-[220px]'}"
		data-testid="sidebar"
		data-collapsed={collapsed}
	>
		<div class="flex h-11 items-center gap-2 px-1">
			<button type="button" class="flex min-w-0 items-center gap-2 rounded-md text-left text-sm font-semibold tracking-tight {collapsed ? 'flex-none' : 'flex-1'}" aria-label={t('about.open')} data-tip={t('about.openTip')} onclick={() => (about.open = true)} data-testid="sidebar-about"
				><img src={logo} alt="" class="size-5 flex-none" data-testid="sidebar-logo" />{#if !collapsed}{t('shell.appName')}{/if}</button
			>
			<button
				type="button"
				class="inline-flex size-6 flex-none items-center justify-center rounded-md text-text-2 hover:bg-hover"
				aria-label={collapsed ? t('shell.sidebar.expand') : t('shell.sidebar.collapse')}
				data-tip={t('shell.sidebar.toggleTip')}
				onclick={() => (collapsed = !collapsed)}
				data-testid="sidebar-toggle"
			>
				{#if collapsed}<PanelLeftOpen size={15} strokeWidth={1.75} />{:else}<PanelLeftClose size={15} strokeWidth={1.75} />{/if}
			</button>
		</div>

		<button data-tip={t('shell.sidebar.searchTip')}
			type="button"
			class="mb-2 flex h-7 items-center gap-2 rounded-md border border-border bg-surface px-2 text-text-3 hover:border-border-strong"
			onclick={() => (paletteOpen = true)}
			aria-label={t('shell.sidebar.searchAria')}
			data-testid="palette-open"
		>
			<Search size={14} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
			{#if !collapsed}
				<span class="flex-1 truncate text-left text-[12.5px]">{t('shell.sidebar.search')}</span>
				<Kbd keys={['Ctrl', 'K']} />
			{/if}
		</button>

		<a href="/" class={navItem(path === '/')} data-testid="nav-home" data-tip={t('shell.nav.todayTip')}>
			<CalendarDays size={15} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
			{#if !collapsed}<span class="flex-1 truncate">{t('shell.nav.today')}</span><Kbd keys={['Alt', '1']} />{/if}
		</a>
		<a href="/week" class={navItem(path.startsWith('/week'))} data-testid="nav-week" data-tip={t('shell.nav.weekTip')}>
			<CalendarRange size={15} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
			{#if !collapsed}<span class="flex-1 truncate">{t('shell.nav.week')}</span><Kbd keys={['Alt', '6']} />{/if}
		</a>

		<a href="/inbox" class={navItem(path.startsWith('/inbox') && currentSaved === null)} data-testid="nav-inbox" data-tip={t('shell.nav.inboxTip')}>
			<InboxIcon size={15} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
			{#if !collapsed}<span class="flex-1 truncate">{t('shell.nav.inbox')}</span><Kbd keys={['Alt', '2']} />{/if}
		</a>

		<a
			href="/github"
			class="{navItem(path.startsWith('/github') && currentSearch === null)} relative"
			data-testid="nav-github"
			data-tip={inboxTip}
			aria-label={inboxAria}
		>
			<Bell size={15} strokeWidth={1.75} class="flex-none {inboxBadge?.urgent ? 'text-accent' : ''}" aria-hidden="true" />
			{#if !collapsed}<span class="flex-1 truncate">{t('shell.nav.github')}</span>{/if}
			{#if inboxBadge !== null}
				{#if collapsed}
					<span class="num absolute -top-0.5 right-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold {inboxBadge.urgent ? 'bg-accent-solid text-on-accent' : 'bg-hover text-text-2'}" data-testid="nav-github-count" data-urgent={inboxBadge.urgent}>{inboxBadge.text}</span>
				{:else}
					<span class="num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold {inboxBadge.urgent ? 'bg-accent-solid text-on-accent' : 'bg-hover text-text-2'}" data-testid="nav-github-count" data-urgent={inboxBadge.urgent}>{inboxBadge.text}</span>
				{/if}
			{/if}
			{#if !collapsed}<Kbd keys={['Alt', '4']} />{/if}
		</a>
		{#if !collapsed && path.startsWith('/github') && githubInbox.value !== null}
			{#each INBOX_GROUPS as group (group)}
				<a
					href="/github?group={group}"
					class="{navItem(currentGroup === group)} pl-[30px] text-[12.5px]"
					data-tip={t('shell.nav.githubGroupTip', { title: GROUP_INFO[group].title, number: GROUP_INFO[group].number })}
					data-testid="nav-github-group"
					data-group={group}
				>
					<span class="flex-1 truncate">{GROUP_INFO[group].nav}</span>
					{#if githubInbox.value.view.counts[group] > 0}<span class="num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] font-semibold {group === 'asks' && githubInbox.value.view.urgent > 0 ? 'bg-accent-solid text-on-accent' : 'bg-hover text-text-2'}">{badge(githubInbox.value.view.counts[group])}</span>{/if}
				</a>
			{/each}
		{/if}

		<a
			href="/estimate"
			class={navItem(path.startsWith('/estimate'))}
			data-testid="nav-unestimated"
			data-tip={unestimatedCount > 0 ? t('shell.nav.unestimatedCountTip', { count: unestimatedCount }) : t('shell.nav.unestimatedTip')}
		>
			<Gauge size={15} strokeWidth={1.75} class="flex-none {unestimatedCount > 0 ? 'text-warn' : ''}" aria-hidden="true" />
			{#if !collapsed}<span class="flex-1 truncate">{t('shell.nav.unestimated')}</span>{/if}
			{#if unestimatedCount > 0}
				<span class="num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-warn-bg px-1.5 text-[11px] font-semibold text-warn" data-testid="nav-unestimated-count"
					>{unestimatedCount}</span
				>
			{/if}
			{#if !collapsed}<Kbd keys={['Alt', '5']} />{/if}
		</a>

		{#if !collapsed}<div class="px-2 pt-3.5 pb-1 text-[11px] font-medium text-text-3">{t('shell.nav.projects')}</div>{/if}
		<a href="/kanban" class={navItem(path.startsWith('/kanban') && currentProject === null)} data-testid="nav-kanban" data-tip={t('shell.nav.kanbanTip')}>
			<KanbanSquare size={15} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
			{#if !collapsed}<span class="flex-1 truncate">{t('shell.nav.kanban')}</span><Kbd keys={['Alt', '3']} />{/if}
		</a>
		{#if !collapsed}
			{#each projects as project (project.id.value)}
				<a
					href="/kanban?project={project.id.value}"
					class={navItem(currentProject === project.id.value)}
					data-tip={t('shell.nav.projectTip', { owner: project.project.ownerLogin, title: project.project.title })}
					data-testid="nav-project"
				>
					<span class="ml-0.5 size-2 flex-none rounded-full bg-lb-blue" aria-hidden="true"></span>
					<span class="flex-1 truncate">{project.project.ownerLogin} · {project.project.title}</span>
				</a>
			{/each}
		{/if}

		{#if !collapsed && savedSearches.length > 0}
			<div class="flex items-center px-2 pt-3.5 pb-1 text-[11px] font-medium text-text-3">
				<span class="flex-1">{t('shell.nav.savedSearches')}</span>
				<a href="/settings/inbox" class="inline-flex size-5 items-center justify-center rounded-sm hover:bg-hover hover:text-text" aria-label={t('shell.nav.newSearch')} data-tip={t('shell.nav.newSearchTip')} data-testid="nav-search-new"><Plus size={12} strokeWidth={2} /></a>
			</div>
			{#each savedSearches as search (search.id)}
				<a href="/github?search={search.id}" class={navItem(currentSearch === search.id)} data-tip={t('shell.nav.savedSearchTip', { name: search.name, query: search.query })} data-testid="nav-saved-search">
					<Search size={14} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
					<span class="flex-1 truncate">{search.name}</span>
				</a>
			{/each}
		{/if}

		{#if !collapsed && savedViews.length > 0}
			<div class="px-2 pt-3.5 pb-1 text-[11px] font-medium text-text-3">{t('shell.nav.savedViews')}</div>
			{#each savedViews as view (view.id)}
				<div class="group relative">
					<a href={savedHref(view)} class="{navItem(currentSaved?.id === view.id)} pr-7" data-tip={t('shell.nav.savedViewTip', { name: view.name })} data-testid="nav-saved-view">
						<Bookmark size={14} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
						<span class="flex-1 truncate" data-testid="saved-view-name">{view.name}</span>
						<span class="num text-[11px] text-text-3 group-hover:invisible" data-testid="saved-view-count">{savedCount(view) ?? ''}</span>
					</a>
					<button data-tip={t('shell.nav.deleteViewTip')}
						type="button"
						class="absolute top-1 right-1 hidden size-5 items-center justify-center rounded-sm text-text-3 group-hover:inline-flex hover:bg-hover hover:text-err"
						aria-label={t('shell.nav.deleteViewAria', { name: view.name })}
						onclick={() => deleteView(view)}
						data-testid="saved-view-delete"><X size={12} strokeWidth={2} /></button
					>
				</div>
			{/each}
		{/if}

		<div class="flex-1"></div>

		{#if updates.available !== null}
			<button
				type="button"
				class="mb-1 flex flex-none items-center gap-2 rounded-md border border-accent/25 bg-accent-bg text-left text-accent hover:border-accent/50 {collapsed ? 'h-8 justify-center' : 'px-2 py-1.5'}"
				aria-label={t('shell.update.noticeTip', { version: updates.available.version })}
				data-tip={t('shell.update.noticeTip', { version: updates.available.version })}
				onclick={() => (updates.open = true)}
				data-testid="update-notice"
			>
				<Download size={15} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
				{#if !collapsed}
					<span class="flex min-w-0 flex-1 flex-col">
						<span class="truncate text-[12.5px] leading-4 font-medium">{t('shell.update.notice')}</span>
						<span class="num truncate text-[11px] leading-4 text-text-2" data-testid="update-notice-version">{updates.available.version}</span>
					</span>
				{/if}
			</button>
		{/if}
		<a href="/settings" class={navItem(path.startsWith('/settings'))} data-testid="nav-settings" data-tip={t('shell.nav.settingsTip')}>
			<Settings size={15} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
			{#if !collapsed}<span class="flex-1 truncate">{t('shell.nav.settings')}</span><Kbd keys={['Ctrl', ',']} />{/if}
		</a>
		{#if !collapsed}
			<div class="mt-1.5 flex items-center gap-2 border-t border-border p-2" data-testid="sidebar-account">
				{#if connection?.status === 'connected'}
					<span
						class="inline-flex size-6 flex-none items-center justify-center rounded-full border border-lb-blue/35 bg-lb-blue/20 text-[10px] font-semibold text-lb-blue"
						aria-hidden="true">{connection.account.login.slice(0, 2).toUpperCase()}</span
					>
					<div class="min-w-0">
						<div class="truncate text-[12.5px] font-medium">{connection.account.login}</div>
						<div class="flex items-center gap-1.5 text-[11px] text-text-3"><span class="size-1.5 rounded-full bg-ok"></span>{t('shell.sidebar.accountConnected')}</div>
					</div>
				{:else}
					<div class="flex items-center gap-1.5 text-[11px] text-text-3"><span class="size-1.5 rounded-full bg-text-3"></span>{t('shell.sidebar.accountDisconnected')}</div>
				{/if}
			</div>
		{/if}
	</aside>

	<div class="flex h-full min-w-0 flex-1 flex-col">
		<header class="flex h-11 flex-none items-center gap-2.5 pr-3.5 pl-2">
			<div class="flex min-w-0 flex-1 items-center gap-1.5 text-[13px]" data-testid="breadcrumb">
				{#each crumb as part, i (i)}
					{#if i > 0}<span class="text-text-3">/</span>{/if}
					<span class={i === crumb.length - 1 ? 'font-medium text-text' : 'text-text-3'}>{part}</span>
				{/each}
			</div>
			{#if syncStatus.problem !== null}
				<span
					class="inline-flex h-[26px] max-w-[360px] items-center gap-1.5 truncate rounded-full bg-err-bg px-2.5 text-xs text-err"
					data-tip={syncStatus.problem}
					data-testid="sync-problem"><WifiOff size={14} strokeWidth={1.75} class="flex-none" aria-hidden="true" />{syncStatus.problem}</span
				>
			{/if}
			{#if syncStatus.running}
				<span class="inline-flex h-[26px] items-center gap-1.5 px-2 text-xs text-text-2" data-testid="sync-status"
					><RefreshCw size={13} strokeWidth={1.75} class="animate-spin" aria-hidden="true" />{t('shell.sync.running')}</span
				>
			{:else if syncStatus.lastRunAt !== null}
				<span class="inline-flex h-[26px] items-center gap-1.5 px-2 text-xs text-ok" data-testid="sync-status"
					><CircleCheck size={13} strokeWidth={1.75} aria-hidden="true" />{t('common.syncedAt', { time: formatTime(syncStatus.lastRunAt) })}</span
				>
			{/if}
			<!-- Last, against the edge: the sync status comes and goes, and would move the pause button under the pointer. -->
			<TimerBar />
		</header>
		<div class="relative min-h-0 flex-1 overflow-auto rounded-tl-lg border-t border-l border-border bg-surface" data-testid="content">
			{@render children()}
		</div>
	</div>
</div>

<CommandPalette bind:open={paletteOpen} onHelp={() => (shortcutsHelp.open = true)} />
<AboutDialog />
<ShortcutsHelp bind:open={shortcutsHelp.open} />
<IdlePrompt />
<DeepWork />
<UpdateDialog onquit={quit} />
<Tooltip />
{#if drawerTaskId !== null && !path.startsWith('/tasks')}<TaskDrawer taskId={drawerTaskId} />{/if}
<Toaster />
