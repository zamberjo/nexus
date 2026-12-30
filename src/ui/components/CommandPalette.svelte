<script lang="ts">
	import { goto } from '$app/navigation';
	import { ArrowRight, Check, CornerDownLeft } from '@lucide/svelte';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { formatMinutes, parseDuration } from '../format';
	import { preferences } from '../preferences.svelte';
	import { columnTone } from '../tones';
	import { assignTask, createTask, moveTask, openOnGitHub, planForDay, setEstimate, toggleTaskTimer } from '../task-actions';
	import { syncAllProjects } from '../sync-status.svelte';
	import { openTask } from '../drawer';
	import { timer, toggleTimer } from '../timer.svelte';
	import { setTheme, theme } from '../theme.svelte';
	import Kbd from './Kbd.svelte';
	import PrBadge from './PrBadge.svelte';
	import ChecksBadge from './ChecksBadge.svelte';
	import LabelChip from './LabelChip.svelte';
	import Avatar from './Avatar.svelte';
	import PriorityGlyph from './PriorityGlyph.svelte';
	import ColumnChip from './ColumnChip.svelte';
	import { paletteMarks } from '../palette-marks';
	import { rememberFocus } from '../focus-return';
	import { PRIORITY_LABEL } from '../inbox-query';
	import { chooseDeepWork } from '../deep-work.svelte';
	import { about } from '../about.svelte';
	import { t } from '../i18n';

	// Ctrl+K: search tasks (#42, repo:, status:, is:open), act on them without the mouse, and navigate.
	let { open = $bindable(), onHelp = null }: { open: boolean; onHelp?: (() => void) | null } = $props();

	type ItemKind = 'task' | 'action' | 'command' | 'option';
	/** Palette tabs (Tab cycles through them): all, tasks, actions or screens. */
	type Tab = 'all' | 'tasks' | 'actions' | 'nav';
	const TABS: readonly { id: Tab; label: string }[] = [
		{ id: 'all', label: t('shell.palette.tabs.all') },
		{ id: 'tasks', label: t('shell.palette.tabs.tasks') },
		{ id: 'actions', label: t('shell.palette.tabs.actions') },
		{ id: 'nav', label: t('shell.palette.tabs.nav') }
	];
	interface Item {
		readonly id: string;
		readonly kind: ItemKind;
		/** Command that goes to a screen ("Go to"). */
		readonly nav?: boolean;
		readonly label: string;
		readonly hint: string;
		readonly task: Task | null;
		readonly checked?: boolean;
		readonly tone?: string;
		/** `'keep-open'`: the action opens a submenu and the palette stays open. */
		readonly run: () => Promise<AppError | null | 'keep-open'>;
	}
	/** Submenu open on a task (move, assign, estimate). */
	type Mode = { kind: 'root' } | { kind: 'move' | 'assign' | 'estimate'; task: Task };

	let mode = $state<Mode>({ kind: 'root' });
	let tab = $state<Tab>('all');
	let query = $state('');
	let tasks = $state<readonly Task[]>([]);
	let selected = $state(0);
	let searching = $state(false);
	let error = $state<string | null>(null);
	let input = $state<HTMLInputElement | null>(null);
	let columnsByConfig = $state<Record<string, readonly KanbanColumn[]>>({});
	let people = $state<readonly string[]>([]);

	const nav = (path: string) => async () => {
		await goto(path);
		return null;
	};
	const done = (action: () => Promise<unknown>) => async () => {
		await action();
		return null;
	};

	const commands = $derived.by((): Item[] => {
		const list: Item[] = [
			{ id: 'go-today', kind: 'command', nav: true, label: t('shell.palette.commands.goToday'), hint: 'Alt+1', task: null, run: nav('/') },
			{ id: 'go-week', kind: 'command', nav: true, label: t('shell.palette.commands.goWeek'), hint: 'Alt+6', task: null, run: nav('/week') },
			{ id: 'go-inbox', kind: 'command', nav: true, label: t('shell.palette.commands.goInbox'), hint: 'Alt+2', task: null, run: nav('/inbox') },
			{ id: 'go-kanban', kind: 'command', nav: true, label: t('shell.palette.commands.goKanban'), hint: 'Alt+3', task: null, run: nav('/kanban') },
			{ id: 'go-github', kind: 'command', nav: true, label: t('shell.palette.commands.goGitHub'), hint: 'Alt+4', task: null, run: nav('/github') },
			{ id: 'go-estimate', kind: 'command', nav: true, label: t('shell.palette.commands.goEstimate'), hint: 'Alt+5', task: null, run: nav('/estimate') },
			{ id: 'go-settings', kind: 'command', nav: true, label: t('shell.palette.commands.goSettings'), hint: 'Ctrl+,', task: null, run: nav('/settings') },
			{
				id: 'theme',
				kind: 'command',
				label: theme.resolved === 'dark' ? t('shell.palette.commands.lightTheme') : t('shell.palette.commands.darkTheme'),
				hint: '',
				task: null,
				run: done(() => setTheme(theme.resolved === 'dark' ? 'light' : 'dark'))
			},
			{ id: 'sync', kind: 'command', label: t('shell.palette.commands.sync'), hint: '', task: null, run: done(syncAllProjects) },
			{ id: 'timer', kind: 'command', label: timer.running === null ? t('shell.palette.commands.resumeTimer') : t('shell.palette.commands.pauseTimer'), hint: 'Ctrl+.', task: null, run: toggleTimer },
			{ id: 'about', kind: 'command', label: t('about.open'), hint: '', task: null, run: done(async () => (about.open = true)) },
			{
				id: 'help',
				kind: 'command',
				label: t('shell.palette.commands.help'),
				hint: '?',
				task: null,
				run: async () => {
					onHelp?.();
					return null;
				}
			}
		];
		const title = query.trim();
		if (title.length > 0 && !title.includes(':') && !title.startsWith('#')) {
			list.push({
				id: 'create',
				kind: 'command',
				label: t('shell.palette.commands.create', { title }),
				hint: 'Shift+↵',
				task: null,
				run: async () => {
					const created = await createTask(title);
					if ('error' in created) return created.error;
					await openTask(created.id);
					return null;
				}
			});
		}
		const needle = title.toLowerCase();
		return list.filter((c) => c.id === 'create' || needle === '' || c.label.toLowerCase().includes(needle));
	});

	/** Actions on the first task found (what the design calls "Actions on …"). */
	const actions = $derived.by((): Item[] => {
		const task = tasks[0];
		if (task === undefined || query.trim() === '') return [];
		const list: Item[] = [
			{ id: 'a-open', kind: 'action', label: t('shell.palette.actions.open'), hint: '↵', task, run: done(() => openTask(task.id.value)) },
			{ id: 'a-timer', kind: 'action', label: t('shell.palette.actions.timer'), hint: 'Ctrl+↵', task, run: () => toggleTaskTimer(task.id.value) },
			{ id: 'a-deep-work', kind: 'action', label: t('deepWork.open'), hint: '', task, run: done(async () => chooseDeepWork(task)) },
			{ id: 'a-plan', kind: 'action', label: t('shell.palette.actions.plan'), hint: 'Alt+↵', task, run: () => planForDay([task.id.value], null) }
		];
		if (task.github?.projectConfigId) list.push({ id: 'a-move', kind: 'action', label: t('shell.palette.actions.move'), hint: '', task, run: enter('move', task) });
		if (task.github !== null) list.push({ id: 'a-assign', kind: 'action', label: t('shell.palette.actions.assign'), hint: '', task, run: enter('assign', task) });
		if (task.github !== null) list.push({ id: 'a-github', kind: 'action', label: t('shell.palette.actions.github'), hint: '', task, run: () => openOnGitHub(task.id.value) });
		list.push({ id: 'a-estimate', kind: 'action', label: t('shell.palette.actions.estimate'), hint: '', task, run: enter('estimate', task) });
		return list;
	});

	const options = $derived.by((): Item[] => {
		if (mode.kind === 'root') return [];
		const task = mode.task;
		const needle = query.trim().toLowerCase();
		if (mode.kind === 'move') {
			const columns = task.github?.projectConfigId ? (columnsByConfig[task.github.projectConfigId] ?? []) : [];
			return columns
				.filter((c) => needle === '' || c.name.toLowerCase().includes(needle))
				.map((c) => ({
					id: `move-${c.optionId}`,
					kind: 'option' as const,
					label: c.name,
					hint: '',
					task,
					tone: columnTone(c.name),
					checked: task.kanbanColumn?.equals(c) ?? false,
					run: () =>
						moveTask(task.id.value, c.optionId, task.kanbanColumn === null ? null : { fromOptionId: task.kanbanColumn.optionId, toName: c.name })
				}));
		}
		if (mode.kind === 'assign') {
			const current = task.details.assignees;
			return people
				.filter((login) => needle === '' || login.toLowerCase().includes(needle))
				.map((login) => ({
					id: `assign-${login}`,
					kind: 'option' as const,
					label: `@${login}`,
					hint: current.includes(login) ? t('shell.palette.assignHint.remove') : t('shell.palette.assignHint.add'),
					task,
					checked: current.includes(login),
					run: () => assignTask(task.id.value, current.includes(login) ? current.filter((l) => l !== login) : [...current, login])
				}));
		}
		// Typed amount: minutes (`90`) or hours (`1h30`, `1,5h`).
		const typed = parseDuration(query);
		const presets: [string, number | null][] = [...preferences.value.estimatePresetsMinutes.map((m): [string, number] => [formatMinutes(m), m]), [t('shell.palette.estimateNone'), null]];
		const list: Item[] = presets.map(([label, minutes]) => ({
			id: `est-${label}`,
			kind: 'option',
			label,
			hint: '',
			task,
			checked: (task.estimate?.minutes ?? null) === minutes,
			run: () => setEstimate(task.id.value, minutes === null ? '' : String(minutes))
		}));
		if (typed !== null) {
			list.unshift({ id: 'est-typed', kind: 'option', label: t('shell.palette.estimateTyped', { minutes: typed, duration: formatMinutes(typed) }), hint: '↵', task, run: () => setEstimate(task.id.value, String(typed)) });
		}
		return list;
	});

	const taskItems = $derived<Item[]>(
		tasks.map((task) => ({
			id: `task-${task.id.value}`,
			kind: 'task' as const,
			label: task.title.value,
			hint: task.github?.issue.toString() ?? t('shell.localReference'),
			task,
			run: done(() => openTask(task.id.value))
		}))
	);
	/** Item count per tab, shown on the tab. */
	const tabCounts = $derived<Record<Tab, number>>({
		all: taskItems.length + actions.length + commands.length,
		tasks: taskItems.length,
		actions: actions.length + commands.filter((c) => !c.nav).length,
		nav: commands.filter((c) => c.nav).length
	});
	const items = $derived<Item[]>(
		mode.kind !== 'root'
			? options
			: tab === 'tasks'
				? taskItems
				: tab === 'actions'
					? [...actions, ...commands.filter((c) => !c.nav)]
					: tab === 'nav'
						? commands.filter((c) => c.nav)
						: [...taskItems, ...actions, ...commands]
	);
	/** Task previewed on the right: the one behind the selected item. */
	const preview = $derived(mode.kind === 'root' ? (items[selected]?.task ?? null) : null);
	const plainQuery = $derived(/^[^:#]+$/.test(query.trim()) ? query.trim() : '');
	const noResults = $derived(mode.kind === 'root' && !searching && query.trim() !== '' && tasks.length === 0 && tab !== 'nav');

	function enter(kind: 'move' | 'assign' | 'estimate', task: Task) {
		return async (): Promise<AppError | null | 'keep-open'> => {
			const app = await nexus();
			if (app.isErr()) return app.error;
			if (kind === 'move') {
				const configs = await app.value.github.projects.configured.execute();
				if (configs.isOk()) columnsByConfig = Object.fromEntries(configs.value.map((c) => [c.id.value, c.columns]));
			}
			if (kind === 'assign') {
				const inbox = await app.value.tasks.inbox.execute();
				const connection = await app.value.github.connection.execute();
				const known = inbox.isOk() ? inbox.value.tasks.flatMap((t) => [...t.details.assignees]) : [];
				const me = connection.isOk() && connection.value.status === 'connected' ? [connection.value.account.login] : [];
				people = [...new Set([...me, ...task.details.assignees, ...known])];
			}
			mode = { kind, task };
			query = '';
			selected = 0;
			return 'keep-open';
		};
	}

	/** The search under way (or the last one). */
	let search: Promise<void> = Promise.resolve();

	// Search tasks on every keystroke (root mode only).
	$effect(() => {
		const raw = query.trim();
		if (mode.kind !== 'root') return;
		search = (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			searching = true;
			const found = await app.value.tasks.search.execute(raw === '' ? 'is:open' : raw);
			if (raw !== query.trim()) return;
			searching = false;
			tasks = found.isOk() ? found.value.slice(0, 8) : [];
			selected = 0;
		})();
	});

	let dialog = $state<HTMLElement | null>(null);
	$effect(() => {
		if (!open) return;
		const restoreFocus = rememberFocus(() => dialog);
		mode = { kind: 'root' };
		tab = 'all';
		query = '';
		error = null;
		queueMicrotask(() => input?.focus());
		return restoreFocus;
	});

	async function choose(item: Item, how: 'open' | 'timer' | 'plan' | 'create') {
		const create = how === 'create' ? commands.find((c) => c.id === 'create') : undefined;
		const failure =
			create !== undefined
				? await create.run()
				: item.kind !== 'task' || how === 'open'
					? await item.run()
					: how === 'timer'
						? await toggleTaskTimer(item.task!.id.value)
						: await planForDay([item.task!.id.value], null);
		if (failure === 'keep-open') {
			queueMicrotask(() => input?.focus());
			return;
		}
		if (failure !== null) {
			error = errorMessage(failure);
			return;
		}
		open = false;
	}

	/**
	 * What Enter does, once the results are those of what is typed: typing fast,
	 * the list still shows the previous ones, and it would act on another task.
	 */
	async function confirm(how: 'open' | 'timer' | 'plan' | 'create') {
		let settled: Promise<void>;
		do {
			settled = search;
			await settled;
		} while (settled !== search);
		if (!open) return;
		const item = items[selected] ?? (how === 'create' ? commands[0] : undefined);
		if (item !== undefined) await choose(item, how);
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Tab' && mode.kind === 'root') {
			event.preventDefault();
			const index = TABS.findIndex((t) => t.id === tab);
			tab = TABS[(index + (event.shiftKey ? TABS.length - 1 : 1)) % TABS.length]!.id;
			selected = 0;
			return;
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			if (mode.kind !== 'root') {
				mode = { kind: 'root' };
				query = '';
			} else open = false;
		} else if (event.key === 'Backspace' && query === '' && mode.kind !== 'root') {
			event.preventDefault();
			mode = { kind: 'root' };
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			selected = Math.min(selected + 1, items.length - 1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			selected = Math.max(selected - 1, 0);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			void confirm(event.shiftKey && mode.kind === 'root' ? 'create' : event.ctrlKey || event.metaKey ? 'timer' : event.altKey ? 'plan' : 'open');
		}
	}

	const TEST_ID: Record<ItemKind, string> = { task: 'palette-task', action: 'palette-action', command: 'palette-command', option: 'palette-option' };
	const MODE_LABEL = { move: t('shell.palette.modes.move'), assign: t('shell.palette.modes.assign'), estimate: t('shell.palette.modes.estimate') } as const;
	const sectionOf = (item: Item) =>
		item.kind === 'task'
			? query.trim() === ''
				? t('shell.palette.sections.openTasks')
				: t('shell.palette.sections.tasks', { count: tasks.length })
			: item.kind === 'action'
				? t('shell.palette.sections.actionsOn', { title: item.task?.title.value ?? '' })
				: item.nav
					? t('shell.palette.sections.nav')
					: item.kind === 'command'
						? t('shell.palette.sections.commands')
						: '';
	const sectionKey = (item: Item) => (item.kind === 'command' ? (item.nav ? 'nav' : 'command') : item.kind);
</script>

{#if open}
	<div class="nx-scrim-in fixed inset-0 z-50 flex items-start justify-center bg-scrim pt-[76px]" role="presentation" onclick={() => (open = false)}>
		<div
			class="nx-palette-in {preview !== null ? 'w-[800px]' : 'w-[640px]'} max-w-[92vw] overflow-hidden rounded-lg border border-border-strong bg-elevated text-xs shadow-2"
			bind:this={dialog}
			role="dialog"
			aria-modal="true"
			aria-label={t('shell.palette.aria')}
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={() => {}}
			data-testid="palette"
			data-mode={mode.kind}
			data-tab={tab}
		>
			<div class="flex h-12 items-center gap-2.5 border-b border-border px-4">
				{#if mode.kind !== 'root'}
					<span class="inline-flex h-6 flex-none items-center gap-1 rounded-md bg-active px-2 text-[12px] font-medium" data-testid="palette-mode"
						>{MODE_LABEL[mode.kind]} <ArrowRight size={12} strokeWidth={2} aria-hidden="true" /> <span class="max-w-40 truncate text-text-2">{mode.task.title.value}</span></span
					>
				{/if}
				<input
					bind:this={input}
					bind:value={query}
					onkeydown={onKeydown}
					placeholder={mode.kind === 'root' ? t('shell.palette.placeholder.root') : mode.kind === 'estimate' ? t('shell.palette.placeholder.estimate') : t('shell.palette.placeholder.filter')}
					class="h-full min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-text-3"
					data-testid="palette-input"
				/>
				<Kbd keys={['Esc']} />
			</div>
			{#if mode.kind === 'root'}
				<div class="flex items-center gap-0.5 border-b border-border px-3 py-1.5" role="tablist" aria-label={t('shell.palette.tabsAria')}>
					{#each TABS as tabItem (tabItem.id)}
						<button
							type="button"
							role="tab"
							aria-selected={tab === tabItem.id}
							class="inline-flex h-6 items-center gap-1.5 rounded-md px-[9px] text-xs {tab === tabItem.id ? 'bg-active font-medium text-text' : 'text-text-2 hover:bg-hover hover:text-text'}"
							data-tip={t('shell.palette.tabTip', { what: tabItem.id === 'all' ? t('shell.palette.allResults') : tabItem.label.toLowerCase() })}
							onclick={() => ((tab = tabItem.id), (selected = 0), input?.focus())}
							data-testid="palette-tab"
							data-tab-id={tabItem.id}>{tabItem.label} <span class="num text-[11px] text-text-3">{tabCounts[tabItem.id]}</span></button
						>
					{/each}
				</div>
			{/if}
			<div class="flex min-h-[300px]">
				<ul class="max-h-[420px] min-w-0 flex-1 overflow-y-auto px-1.5 py-1">
					{#if searching && tasks.length === 0 && mode.kind === 'root' && tab !== 'nav'}
						<li class="px-3 pt-2 pb-1 text-[11px] font-medium text-text-3">{t('shell.palette.searching')}</li>
						{#each [0, 1, 2] as i (i)}
							<li class="flex h-[34px] items-center gap-3 px-3" data-testid="palette-loading"><div class="nx-skeleton h-3" style="width: {[58, 44, 66][i]}%"></div><div class="flex-1"></div><div class="nx-skeleton h-3 w-20"></div></li>
						{/each}
					{/if}
					{#if noResults}
						<li class="px-3 pt-4 pb-2 text-[13px] text-text-2" data-testid="palette-no-results">{t('shell.palette.noResults', { query: query.trim() })}</li>
					{/if}
					{#each items as item, i (item.id)}
						{#if mode.kind === 'root' && (i === 0 || sectionKey(items[i - 1]!) !== sectionKey(item))}
							<li class="px-3 pt-2 pb-1 text-[11px] font-medium text-text-3">{sectionOf(item)}</li>
						{/if}
						<li>
							<button
								data-tip={item.hint === '' || item.kind === 'task' ? item.label : `${item.label} (${item.hint})`}
								type="button"
								class="flex w-full items-center gap-2.5 rounded-md px-3 text-left text-[13px] {item.kind === 'task' ? 'h-[34px]' : 'h-8'} {i === selected
									? 'bg-active text-text shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--nx-accent)_30%,transparent)]'
									: 'text-text-2'}"
								onclick={() => choose(item, 'open')}
								onmouseenter={() => (selected = i)}
								data-testid={TEST_ID[item.kind]}
								data-selected={i === selected}
								data-value={item.label}
							>
								{#if item.kind === 'option'}
									<span class="inline-flex w-4 flex-none justify-center text-accent">{#if item.checked}<Check size={14} strokeWidth={2.25} />{/if}</span>
									{#if item.tone}<span class="size-[7px] flex-none rounded-full" style="background: {item.tone}" aria-hidden="true"></span>{/if}
								{/if}
								<span class="min-w-0 flex-1 truncate {item.kind === 'task' && i === selected ? 'font-medium' : ''}"
									>{#if item.kind === 'task'}{#each paletteMarks(item.label, plainQuery) as part, p (p)}{#if part.hit}<mark class="rounded-[2px] bg-accent-bg font-semibold text-accent" data-testid="palette-mark">{part.text}</mark>{:else}{part.text}{/if}{/each}{:else}{item.label}{/if}</span
								>
								{#if item.kind === 'task' && item.task?.kanbanColumn}
									<ColumnChip current={item.task.kanbanColumn} />
								{/if}
								{#if item.hint !== ''}
									{#if item.kind === 'task' || item.kind === 'option'}<span class="num w-[100px] flex-none truncate text-right text-[11.5px] text-text-3">{item.hint}</span>
									{:else}<Kbd keys={item.hint.split('+')} />{/if}
								{/if}
							</button>
						</li>
					{:else}
						{#if mode.kind !== 'root'}<li class="px-4 py-3 text-text-3" data-testid="palette-empty">{t('shell.palette.empty')}</li>{/if}
					{/each}
					{#if noResults}
						<li class="mx-3 mt-3 mb-2 flex flex-col gap-1 border-t border-border pt-3 text-xs text-text-3" data-testid="palette-tips">
							<span class="font-medium">{t('shell.palette.tips.title')}</span>
							<span>{t('shell.palette.tips.goTo')}</span>
							<span>{t('shell.palette.tips.syntax')}</span>
						</li>
					{/if}
				</ul>
				{#if preview !== null}
					{const pv = $derived(preview)}
					{const pr = $derived(pv.linkedPullRequests.find((p) => p.isActive) ?? pv.linkedPullRequests[0] ?? null)}
					<aside class="flex w-[268px] flex-none flex-col gap-2.5 border-l border-border bg-surface px-4 py-3.5" data-testid="palette-preview">
						<span class="num text-[11.5px] text-text-3">{pv.github?.issue.toString() ?? t('common.localTask')}</span>
						<p class="text-sm leading-snug font-semibold" data-testid="palette-preview-title">{pv.title.value}</p>
						<div class="flex flex-wrap items-center gap-1.5">
							{#if pv.kanbanColumn !== null}
								<ColumnChip current={pv.kanbanColumn} />
							{/if}
							<PriorityGlyph level={pv.priority.level} name={PRIORITY_LABEL[pv.priority.level] ?? pv.priority.level} />
							{#each pv.details.labels as label (label.name)}<LabelChip {label} />{/each}
						</div>
						<div class="h-px bg-border"></div>
						<div class="flex gap-4">
							<div class="flex flex-col gap-px"><span class="text-[11px] text-text-3">{t('shell.palette.preview.estimated')}</span><span class="num text-sm font-semibold {pv.estimate === null ? 'text-text-3' : ''}" data-testid="palette-preview-estimate">{pv.estimate === null ? t('common.unestimated') : formatMinutes(pv.estimate.minutes)}</span></div>
							{#if timer.running?.taskId === pv.id.value}<div class="flex flex-col gap-px"><span class="text-[11px] text-text-3">{t('shell.palette.preview.now')}</span><span class="text-sm font-semibold text-ok">{t('shell.palette.preview.tracking')}</span></div>{/if}
						</div>
						{#if pr !== null}
							<div class="flex items-center gap-1.5"><PrBadge {pr} taskId={pv.id.value} />{#if pr.checks}<ChecksBadge checks={pr.checks} />{/if}</div>
						{/if}
						{#if pv.details.assignees.length > 0}
							<div class="flex items-center gap-1.5 text-xs text-text-3">
								<span class="flex">{#each pv.details.assignees.slice(0, 3) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} size={18} /></span>{/each}</span>
								<span class="truncate">{pv.details.assignees.join(', ')}</span>
							</div>
						{/if}
					</aside>
				{/if}
			</div>
			<p class="flex h-[34px] flex-wrap items-center gap-x-3.5 border-t border-border bg-surface px-4 text-xs text-text-3">
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['↑', '↓']} /> {t('shell.palette.footer.navigate')}</span>
				<span class="inline-flex items-center gap-1.5"><CornerDownLeft size={12} strokeWidth={2} aria-hidden="true" /> {mode.kind === 'root' ? t('shell.palette.footer.open') : t('shell.palette.footer.apply')}</span>
				{#if mode.kind === 'root'}
					<span class="inline-flex items-center gap-1.5"><Kbd keys={['Ctrl', '↵']} /> {t('shell.palette.footer.timer')}</span>
					<span class="inline-flex items-center gap-1.5"><Kbd keys={['Alt', '↵']} /> {t('shell.palette.footer.plan')}</span>
					<span class="inline-flex items-center gap-1.5"><Kbd keys={['Tab']} /> {t('shell.palette.footer.filter')}</span>
				{/if}
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['Esc']} /> {mode.kind === 'root' ? t('shell.palette.footer.close') : t('shell.palette.footer.back')}</span>
			</p>
			{#if error !== null}
				<p class="px-4 pb-2 text-err" role="alert" data-testid="palette-error">{error}</p>
			{/if}
		</div>
	</div>
{/if}
