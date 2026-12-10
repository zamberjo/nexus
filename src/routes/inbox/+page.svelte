<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { Bookmark, ChevronDown, ChevronUp, Inbox as InboxIcon, KanbanSquare, List, MessageSquare, Plus, Search, Table2, X } from '@lucide/svelte';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { Inbox } from '#core/application/tasks/inbox';
	import type { InboxLayout } from '#core/application/ports/saved-views';
	import { nexus } from '../../ui/nexus';
	import { errorMessage } from '../../ui/error-message';
	import { dataVersion, notifyDataChanged } from '../../ui/data-version.svelte';
	import { actionFor } from '../../ui/shortcuts';
	import { formatMinutes } from '../../ui/format';
	import { PR_STATE_LABEL } from '../../ui/tones';
	import { openTask, taskHref } from '../../ui/drawer';
	import { showToast } from '../../ui/toasts.svelte';
	import { completeMany, moveMany, openOnGitHub, planForDay } from '../../ui/task-actions';
	import {
		applyQuery,
		chipsOf,
		clearFilters,
		FILTER_LABEL,
		filterOptions,
		groupTasks,
		parseQuery,
		PRIORITY_LABEL,
		serializeQuery,
		sortTasks,
		toggleValue,
		type FilterKind,
		type GroupBy,
		type InboxQuery,
		type SortKey
	} from '../../ui/inbox-query';
	import Kbd from '../../ui/components/Kbd.svelte';
	import ColumnChip from '../../ui/components/ColumnChip.svelte';
	import { priorityName } from '../../ui/priority-name';
	import PrStack from '../../ui/components/PrStack.svelte';
	import ChecksBadge from '../../ui/components/ChecksBadge.svelte';
	import LabelChip from '../../ui/components/LabelChip.svelte';
	import BranchTag from '../../ui/components/BranchTag.svelte';
	import Avatar from '../../ui/components/Avatar.svelte';
	import PrBadge from '../../ui/components/PrBadge.svelte';
	import PriorityGlyph from '../../ui/components/PriorityGlyph.svelte';
	import DensityToggle from '../../ui/components/DensityToggle.svelte';
	import { densityOf, toggleDensity } from '../../ui/density.svelte';
	import { timer } from '../../ui/timer.svelte';

	// Bandeja: todas las tareas en Lista, Tabla o Roadmap, con filtros combinables y vistas guardadas.
	let inbox = $state<Inbox | null>(null);
	let error = $state<string | null>(null);
	let filterMenu = $state<FilterKind | 'other' | 'root' | null>(null);
	let savingName = $state<string | null>(null);
	let selectedId = $state<string | null>(null);
	let searchInput = $state<HTMLInputElement | null>(null);
	let pendingV = false;
	const density = $derived(densityOf('inbox'));
	/** Tareas marcadas para acciones en lote. */
	let selection = $state<ReadonlySet<string>>(new Set());

	const layout = $derived<InboxLayout>(((['list', 'table', 'roadmap'] as const).find((l) => l === page.url.searchParams.get('view')) ?? 'list') as InboxLayout);
	const query = $derived(parseQuery(page.url.search));
	const ctx = $derived({ plannedToday: inbox?.plannedToday ?? new Set<string>(), trackedMinutes: inbox?.trackedMinutes ?? new Map<string, number>() });
	const columnOrder = $derived([...new Set((inbox?.projects ?? []).flatMap((p) => p.columns.map((c) => c.name)))]);
	const filtered = $derived(inbox === null ? [] : sortTasks(applyQuery(inbox.tasks, query, ctx), query.sort, ctx, columnOrder));
	const groups = $derived(groupTasks(filtered, layout === 'list' ? query.groupBy : 'none', columnOrder));
	const options = $derived(filterOptions(inbox?.tasks ?? []));
	const chips = $derived(chipsOf(query));
	const columnsByConfig = $derived(Object.fromEntries((inbox?.projects ?? []).map((p) => [p.id.value, p.columns])));

	$effect(() => {
		void dataVersion.value;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const result = await app.value.tasks.inbox.execute();
			if (result.isErr()) error = errorMessage(result.error);
			else inbox = result.value;
		})();
	});

	/** Navega a la misma Bandeja con otra consulta o vista, conservando el drawer abierto. */
	function navigate(next: { query?: InboxQuery; layout?: InboxLayout }) {
		const params = new URLSearchParams(serializeQuery(next.query ?? query));
		params.set('view', next.layout ?? layout);
		const task = page.url.searchParams.get('task');
		if (task !== null) params.set('task', task);
		void goto(`/inbox?${params.toString()}`, { reset: false, replace: true });
	}

	function toggleSort(key: SortKey) {
		const sort = query.sort?.key === key ? (query.sort.dir === 'asc' ? { key, dir: 'desc' as const } : null) : { key, dir: 'asc' as const };
		navigate({ query: { ...query, sort } });
	}

	async function saveView(event: SubmitEvent) {
		event.preventDefault();
		const app = await nexus();
		if (app.isErr() || savingName === null) return;
		const saved = await app.value.savedViews.save.execute({ name: savingName, layout, query: serializeQuery(query) });
		if (saved.isErr()) {
			error = errorMessage(saved.error);
			return;
		}
		savingName = null;
		error = null;
		showToast({ kind: 'info', message: `Vista «${saved.value.name}» guardada`, action: null });
		notifyDataChanged();
	}

	const visible = $derived(groups.flatMap((g) => g.tasks));
	const selectedTasks = $derived(visible.filter((t) => selection.has(t.id.value)));
	/** Columnas comunes de la selección: solo si todas son del mismo Project. */
	const batchColumns = $derived.by(() => {
		const configs = new Set(selectedTasks.map((t) => t.github?.projectConfigId ?? null));
		const only = [...configs][0];
		return configs.size === 1 && only !== null && only !== undefined ? (columnsByConfig[only] ?? []) : [];
	});

	function toggleSelected(taskId: string) {
		const next = new Set(selection);
		if (next.has(taskId)) next.delete(taskId);
		else next.add(taskId);
		selection = next;
	}

	async function batch(action: (ids: string[]) => Promise<AppError | null>, message: string | null) {
		const ids = selectedTasks.map((t) => t.id.value);
		const failure = await action(ids);
		if (failure !== null) {
			error = errorMessage(failure);
			return;
		}
		selection = new Set();
		if (message !== null) showToast({ kind: 'info', message, action: null });
	}
	function move(offset: number) {
		if (visible.length === 0) return;
		const index = visible.findIndex((t) => t.id.value === selectedId);
		const next = index === -1 ? (offset > 0 ? 0 : visible.length - 1) : Math.min(Math.max(index + offset, 0), visible.length - 1);
		selectedId = visible[next]!.id.value;
		void tick().then(() => document.querySelector(`[data-task-id="${selectedId}"]`)?.scrollIntoView({ block: 'nearest' }));
	}

	const SHORTCUTS: Record<string, () => void> = {
		j: () => move(1),
		k: () => move(-1),
		arrowdown: () => move(1),
		arrowup: () => move(-1),
		enter: () => {
			if (selectedId !== null) void openTask(selectedId);
		},
		'/': () => searchInput?.focus(),
		' ': () => {
			if (selectedId !== null) toggleSelected(selectedId);
		},
		escape: () => (selection = new Set()),
		o: () => {
			if (selectedId !== null) void openOnGitHub(selectedId).then((failure) => failure !== null && showToast({ kind: 'error', message: errorMessage(failure), action: null }));
		},
		v: () => {
			pendingV = true;
			setTimeout(() => (pendingV = false), 1200);
		}
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		if (event.key === 'Escape' && filterMenu !== null) {
			filterMenu = null;
			return;
		}
		if (pendingV && !event.ctrlKey && !event.altKey && ['k', 'l', 't', 'r', 'd'].includes(event.key.toLowerCase())) {
			pendingV = false;
			event.preventDefault();
			const key = event.key.toLowerCase();
			if (key === 'd') void toggleDensity('inbox');
			else if (key === 'k') void goto('/kanban');
			else navigate({ layout: key === 'l' ? 'list' : key === 'r' ? 'roadmap' : 'table' });
			return;
		}
		if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.closest('a, button, input, select') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	// Roadmap: 6 semanas desde el lunes de esta semana; una barra por tarea con fecha límite.
	const DAY = 86_400_000;
	const weekStart = $derived.by(() => {
		const d = new Date();
		d.setHours(0, 0, 0, 0);
		d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
		return d.getTime();
	});
	const ROADMAP_DAYS = 42;
	const dated = $derived(filtered.filter((t) => t.dueDate !== null));
	const undated = $derived(filtered.filter((t) => t.dueDate === null));
	function bar(task: Task): { left: number; width: number } {
		const [y, m, d] = task.dueDate!.iso.split('-').map(Number) as [number, number, number];
		const end = new Date(y, m - 1, d).getTime() + DAY;
		// Días de trabajo según la estimación, con 6 h por día; mínimo uno.
		const days = Math.max(1, Math.ceil((task.estimate?.minutes ?? 0) / 360));
		const start = end - days * DAY;
		const clamp = (v: number) => Math.min(Math.max(v, 0), ROADMAP_DAYS);
		const from = clamp((start - weekStart) / DAY);
		const to = clamp((end - weekStart) / DAY);
		return { left: (from / ROADMAP_DAYS) * 100, width: Math.max(((to - from) / ROADMAP_DAYS) * 100, 0.8) };
	}

	const segment = (active: boolean) =>
		`inline-flex h-6 items-center gap-1.5 rounded-[5px] px-2.5 text-[12.5px] ${active ? 'bg-active font-medium text-text' : 'text-text-2 hover:text-text'}`;
	const chipButton = 'inline-flex h-6 items-center gap-1 rounded-md border border-border bg-surface px-2 text-xs hover:border-border-strong';
	const SORTABLE: { key: SortKey; label: string; width: string }[] = [
		{ key: 'title', label: 'Título', width: '' },
		{ key: 'issue', label: 'repo#n', width: 'w-[130px]' },
		{ key: 'column', label: 'Columna', width: 'w-[130px]' },
		{ key: 'priority', label: 'Prioridad', width: 'w-[96px]' },
		{ key: 'estimate', label: 'Estim.', width: 'w-[80px]' },
		{ key: 'tracked', label: 'Tiempo', width: 'w-[80px]' },
		{ key: 'pr', label: 'PR', width: 'w-[90px]' },
		{ key: 'due', label: 'Fecha límite', width: 'w-[104px]' },
		{ key: 'assignee', label: 'Assignee', width: 'w-[90px]' }
	];
	const OTHER_FILTERS: { label: string; apply: (q: InboxQuery) => InboxQuery; testId: string }[] = [
		{ label: 'Planificadas hoy', apply: (q) => ({ ...q, planned: q.planned === true ? null : true }), testId: 'filter-planned' },
		{ label: 'Sin estimar', apply: (q) => ({ ...q, unestimated: !q.unestimated }), testId: 'filter-unestimated' },
		{ label: 'Incluir completadas', apply: (q) => ({ ...q, completed: !q.completed }), testId: 'filter-completed' }
	];
	const GROUP_LABEL: Record<GroupBy, string> = { none: 'Ninguna', column: 'Columna', repo: 'Repositorio', priority: 'Prioridad', assignee: 'Assignee' };
	const dueLabel = (iso: string) => {
		const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
		return new Date(y, m - 1, d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
	};
	const valueLabel = (kind: FilterKind, value: string) => (kind === 'pr' ? PR_STATE_LABEL[value as keyof typeof PR_STATE_LABEL] : value);
</script>

<svelte:window onkeydown={onKeydown} />

<main class="relative flex h-full flex-col">
	<div class="flex flex-none flex-wrap items-center gap-2 border-b border-border px-5 py-2.5">
		<h1 class="mr-2 flex items-center gap-2 text-[15px] font-semibold"><InboxIcon size={16} strokeWidth={1.75} aria-hidden="true" />Bandeja</h1>
		<div class="inline-flex rounded-md border border-border-strong p-0.5" role="group" aria-label="Vista">
			<a href="/kanban" class={segment(false)} data-tip="Ver el Kanban" data-testid="layout-kanban"><KanbanSquare size={13} strokeWidth={1.75} aria-hidden="true" />Kanban <Kbd keys={['V', 'K']} /></a>
			<button data-tip="Ver la Bandeja como lista (V L)" type="button" class={segment(layout === 'list')} aria-pressed={layout === 'list'} onclick={() => navigate({ layout: 'list' })} data-testid="layout-list"
				><List size={13} strokeWidth={1.75} aria-hidden="true" />Lista <Kbd keys={['V', 'L']} /></button
			>
			<button data-tip="Ver la Bandeja como tabla (V T)"
				type="button"
				class={segment(layout === 'table' || layout === 'roadmap')}
				aria-pressed={layout === 'table' || layout === 'roadmap'}
				onclick={() => navigate({ layout: 'table' })}
				data-testid="layout-table"><Table2 size={13} strokeWidth={1.75} aria-hidden="true" />Tabla <Kbd keys={['V', 'T']} /></button
			>
		</div>
		{#if layout === 'table' || layout === 'roadmap'}
			<div class="inline-flex rounded-md border border-border p-0.5" role="group" aria-label="Tabla o roadmap">
				<button data-tip="Ver la Bandeja como tabla (V T)" type="button" class={segment(layout === 'table')} aria-pressed={layout === 'table'} onclick={() => navigate({ layout: 'table' })} data-testid="layout-table-grid">Tabla <Kbd keys={['V', 'T']} /></button>
				<button data-tip="Ver las tareas con fecha límite sobre el calendario (V R)" type="button" class={segment(layout === 'roadmap')} aria-pressed={layout === 'roadmap'} onclick={() => navigate({ layout: 'roadmap' })} data-testid="layout-roadmap">Roadmap <Kbd keys={['V', 'R']} /></button>
			</div>
		{/if}
		<div class="flex-1"></div>
		{#if savingName === null}
			<button data-tip="Guardar la búsqueda, los filtros y la vista con un nombre; aparece en la barra lateral" type="button" class={chipButton} onclick={() => (savingName = '')} data-testid="view-save"><Bookmark size={13} strokeWidth={1.75} aria-hidden="true" />Guardar vista</button>
		{:else}
			<form class="flex items-center gap-1.5" onsubmit={saveView}>
				<!-- svelte-ignore a11y_autofocus -->
				<input
					autofocus
					bind:value={savingName}
					placeholder="Nombre de la vista…"
					aria-label="Nombre de la vista"
					class="h-6 w-48 rounded-md border border-border-strong bg-surface px-2 text-xs outline-none focus:border-accent"
					onkeydown={(e) => {
						if (e.key === 'Escape') savingName = null;
					}}
					data-testid="view-name"
				/>
				<button data-tip="Guardar la vista con este nombre" type="submit" class="{chipButton} border-transparent bg-accent-solid text-on-accent" data-testid="view-save-confirm">Guardar</button>
			</form>
		{/if}
	</div>

	<div class="flex flex-none flex-wrap items-center gap-2 px-5 py-2" data-testid="filter-bar">
		{#each chips as chip (chip.id)}
			<span class="inline-flex h-6 items-center gap-1.5 rounded-md border border-border bg-active pl-2 text-xs" data-testid="filter-chip" data-kind={chip.id}>
				<span class="text-text-3">{chip.label}</span><span class="font-medium" data-testid="filter-chip-value">{chip.value}</span>
				<button data-tip="Quitar este filtro"
					type="button"
					class="inline-flex h-full items-center rounded-r-md px-1 text-text-3 hover:bg-hover hover:text-text"
					aria-label="Quitar filtro {chip.label}"
					onclick={() => navigate({ query: chip.remove(query) })}
					data-testid="filter-chip-remove"><X size={12} strokeWidth={2} /></button
				>
			</span>
		{/each}
		<div class="relative">
			<button data-tip="Añadir un filtro: repositorio, label, persona, columna, estado de la PR…" type="button" class={chipButton} onclick={() => (filterMenu = filterMenu === null ? 'root' : null)} aria-expanded={filterMenu !== null} data-testid="filter-add"
				><Plus size={13} strokeWidth={1.75} aria-hidden="true" />Filtro</button
			>
			{#if filterMenu !== null}
				<div class="nx-palette-in absolute top-7 left-0 z-30 flex min-w-[220px] flex-col rounded-lg border border-border bg-elevated p-1 text-[12.5px] shadow-1" data-testid="filter-menu">
					{#if filterMenu === 'root'}
						{#each Object.keys(FILTER_LABEL) as kind (kind)}
							{@const k = kind as FilterKind}
							{#if options[k].length > 0}
								<button data-tip="Filtrar por {FILTER_LABEL[k].toLowerCase()}" type="button" class="flex h-7 items-center rounded-md px-2 text-left hover:bg-hover" onclick={() => (filterMenu = k)} data-testid="filter-kind" data-kind={k}
									>{FILTER_LABEL[k]}</button
								>
							{/if}
						{/each}
						<div class="my-1 border-t border-border"></div>
						{#each OTHER_FILTERS as other (other.testId)}
							<button data-tip="Activar o quitar el filtro «{other.label}»"
								type="button"
								class="flex h-7 items-center rounded-md px-2 text-left hover:bg-hover"
								onclick={() => {
									navigate({ query: other.apply(query) });
									filterMenu = null;
								}}
								data-testid={other.testId}>{other.label}</button
							>
						{/each}
					{:else if filterMenu !== 'other'}
						{@const kind = filterMenu}
						<button type="button" data-tip="Volver a los tipos de filtro" class="flex h-6 items-center px-2 text-left text-[11px] text-text-3 hover:text-text" onclick={() => (filterMenu = 'root')}>‹ {FILTER_LABEL[kind]}</button>
						{#each options[kind] as value (value)}
							{@const active = (kind === 'repo' ? query.repos : kind === 'label' ? query.labels : kind === 'assignee' ? query.assignees : kind === 'column' ? query.columns : query.prStates).includes(value as never)}
							<label class="flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 hover:bg-hover">
								<input type="checkbox" class="accent-accent-solid" checked={active} onchange={() => navigate({ query: toggleValue(query, kind, value) })} data-testid="filter-option" data-kind={kind} data-value={value} />
								<span>{valueLabel(kind, value)}</span>
							</label>
						{/each}
					{/if}
				</div>
			{/if}
		</div>
		<label class="flex h-6 items-center gap-1.5 rounded-md border border-border bg-surface px-2 text-text-3 focus-within:border-accent">
			<Search size={13} strokeWidth={1.75} aria-hidden="true" />
			<input
				bind:this={searchInput}
				value={query.text}
				oninput={(e) => navigate({ query: { ...query, text: e.currentTarget.value } })}
				placeholder="Buscar en la vista…"
				aria-label="Buscar en la vista"
				class="w-44 bg-transparent text-xs text-text outline-none placeholder:text-text-3"
				data-testid="inbox-search"
			/>
			<Kbd keys={['/']} />
		</label>
		{#if layout === 'list'}
			<DensityToggle view="inbox" />
			<label class="ml-auto flex items-center gap-1.5 text-xs text-text-3">
				Agrupar:
				<select
					class="h-6 rounded-md border border-border bg-surface px-1.5 text-xs text-text"
					value={query.groupBy}
					onchange={(e) => navigate({ query: { ...query, groupBy: e.currentTarget.value as GroupBy } })}
					data-testid="inbox-group">{#each Object.entries(GROUP_LABEL) as [value, label] (value)}<option {value}>{label}</option>{/each}</select
				>
			</label>
		{/if}
		<span class="num text-[11.5px] text-text-3 {layout === 'list' ? '' : 'ml-auto'}" data-testid="inbox-count">{filtered.length} tareas</span>
	</div>

	<div class="min-h-0 flex-1 overflow-auto px-5 pb-6" data-testid="inbox-{layout}">
		{#if inbox === null}
			<div class="mt-2 flex flex-col gap-2" data-testid="inbox-loading">
				{#each [0, 1, 2, 3, 4] as i (i)}<div class="nx-skeleton h-9"></div>{/each}
			</div>
		{:else if filtered.length === 0}
			<div class="mx-auto mt-16 flex max-w-sm flex-col items-center gap-2 text-center" data-testid="inbox-empty">
				<Search size={26} strokeWidth={1.5} class="text-text-3" aria-hidden="true" />
				<p class="text-[13px] text-text-2">{chips.length > 0 || query.text !== '' ? 'Ninguna tarea cumple estos filtros.' : 'No hay tareas abiertas.'}</p>
				{#if chips.length > 0 || query.text !== ''}
					<button data-tip="Quitar todos los filtros y la búsqueda" type="button" class="{chipButton} mt-1" onclick={() => navigate({ query: clearFilters(query) })} data-testid="inbox-clear">Quitar filtros</button>
				{:else}
					<a href="/" class="{chipButton} mt-1" data-tip="Ir a Hoy (Alt 1)">Crear una tarea en Hoy</a>
				{/if}
			</div>
		{:else if layout === 'list'}
			{#each groups as group (group.key)}
				<section class="mt-3">
					<h2 class="flex h-8 items-center gap-2 px-1 text-xs font-semibold text-text-2" data-testid="inbox-group-header">
						<span data-testid="inbox-group-name">{group.label}</span><span class="num font-normal text-text-3">{group.tasks.length}</span>
					</h2>
					<ul class="overflow-hidden rounded-lg border border-border">
						{#each group.tasks as task (task.id.value)}
							{@const mainPr = task.linkedPullRequests.find((p) => p.isActive) ?? task.linkedPullRequests[0] ?? null}
							{@const comfortable = density === 'comfortable'}
							<li
								class="flex items-center border-b border-border px-4 transition-[height] duration-150 ease-(--nx-ease) last:border-b-0 {comfortable ? 'h-[60px] gap-3.5' : 'h-8 gap-2.5 text-[13px]'} {selectedId === task.id.value
									? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]'
									: 'hover:bg-hover'} {task.isCompleted ? 'opacity-[.62]' : ''}"
								data-testid="inbox-row"
								data-density={density}
								data-task-id={task.id.value}
								data-selected={selectedId === task.id.value}
							>
								<input
									type="checkbox"
									class="{comfortable ? 'size-[18px]' : 'size-3.5'} flex-none cursor-pointer accent-accent-solid"
									aria-label="Seleccionar {task.title.value}"
									checked={selection.has(task.id.value)}
									onchange={() => toggleSelected(task.id.value)}
									data-testid="row-select"
								/>
								{#if comfortable}
									<div class="flex min-w-0 flex-1 flex-col gap-[5px]">
										<div class="flex min-w-0 items-center gap-2">
											{#if timer.running?.taskId === task.id.value}<span class="size-[7px] flex-none rounded-full bg-ok" data-testid="task-running-dot"></span>{/if}
											<a href={taskHref(task.id.value)} class="truncate text-[15px] leading-[22px] font-medium tracking-[-0.005em] hover:underline {task.isCompleted ? 'text-text-3 line-through' : ''}" data-tip="{task.title.value} · abrir el detalle" data-testid="inbox-title">{task.title.value}</a>
											<PriorityGlyph level={task.priority.level} name={priorityName(task, inbox?.projects ?? [])} />
										</div>
										<div class="flex min-w-0 items-center gap-2.5 overflow-hidden text-xs whitespace-nowrap text-text-3" data-testid="inbox-line2">
											<span class="num flex-none">{task.github?.issue.toString() ?? 'tarea local'}</span>
											{#if task.kanbanColumn !== null}<ColumnChip current={task.kanbanColumn} columns={[]} onMove={null} />{/if}
											{#each task.details.labels.slice(0, 2) as label (label.name)}<LabelChip {label} />{/each}
											{#if task.details.assignees.length > 0}
												<span class="flex flex-none items-center">{#each task.details.assignees.slice(0, 2) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}</span>
											{/if}
											{#if mainPr !== null}<PrBadge pr={mainPr} taskId={task.id.value} showState />{/if}
											{#if mainPr?.checks}<ChecksBadge checks={mainPr.checks} />{/if}
											{#if task.details.commentCount > 0}<span class="num inline-flex flex-none items-center gap-[3px] text-[11.5px]"><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" />{task.details.commentCount}</span>{/if}
										</div>
									</div>
									<div class="flex w-[92px] flex-none flex-col items-end gap-0.5">
										<span class="num {task.estimate === null ? 'font-sans text-[13px] font-semibold text-warn' : 'text-[14px] font-semibold tracking-[-0.01em]'}" data-testid="inbox-estimate">{task.estimate === null ? 'sin estimar' : formatMinutes(task.estimate.minutes)}</span>
										<span class="text-[11px] text-text-3">estimado</span>
									</div>
									<div class="flex w-[84px] flex-none flex-col items-end gap-0.5">
										<span class="num text-[14px] font-semibold tracking-[-0.01em] {(ctx.trackedMinutes.get(task.id.value) ?? 0) === 0 ? 'text-text-3' : ''}" data-testid="inbox-tracked">{(ctx.trackedMinutes.get(task.id.value) ?? 0) === 0 ? '—' : formatMinutes(ctx.trackedMinutes.get(task.id.value) ?? 0)}</span>
										<span class="text-[11px] text-text-3">imputado</span>
									</div>
								{:else}
									<PriorityGlyph level={task.priority.level} name={priorityName(task, inbox?.projects ?? [])} />
									<span class="num w-[104px] flex-none truncate text-[11.5px] text-text-3">{task.github?.issue.toString() ?? 'local'}</span>
									<a href={taskHref(task.id.value)} class="min-w-0 flex-1 truncate font-medium hover:underline {task.isCompleted ? 'line-through' : ''}" data-tip="{task.title.value} · abrir el detalle" data-testid="inbox-title">{task.title.value}</a>
									{#if task.details.labels.length > 0}
										<span class="flex flex-none items-center gap-2.5">{#each task.details.labels as label (label.name)}<LabelChip {label} dot />{/each}</span>
									{/if}
									<div class="flex w-[156px] min-w-0 flex-none">{#if mainPr?.branch}<BranchTag branch={mainPr.branch} />{/if}</div>
									<div class="flex w-[60px] flex-none">{#if mainPr !== null}<PrBadge pr={mainPr} taskId={task.id.value} />{/if}</div>
									<div class="w-[52px] flex-none">{#if mainPr?.checks}<ChecksBadge checks={mainPr.checks} />{/if}</div>
									<div class="w-[34px] flex-none text-[11px] text-text-3">
										{#if task.details.commentCount > 0}<span class="inline-flex items-center gap-[3px]"><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" /><span class="num">{task.details.commentCount}</span></span>{/if}
									</div>
									<span class="num w-[56px] flex-none text-right {task.estimate === null ? 'font-sans text-[11px] text-warn' : 'text-xs text-text-2'}" data-testid="inbox-estimate">{task.estimate === null ? 'sin est.' : formatMinutes(task.estimate.minutes)}</span>
									<div class="flex w-5 flex-none justify-end">{#if task.details.assignees[0] !== undefined}<Avatar login={task.details.assignees[0]} />{/if}</div>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		{:else if layout === 'table'}
			<table class="mt-2 w-full border-separate border-spacing-0 text-[12.5px]" data-testid="inbox-table">
				<thead>
					<tr>
						{#each SORTABLE as column (column.key)}
							<th
								class="sticky top-0 border-b border-border-strong bg-surface py-2 text-left text-[11.5px] font-semibold text-text-3 {column.width}"
								aria-sort={query.sort?.key === column.key ? (query.sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
							>
								<button data-tip="Ordenar por {column.label.toLowerCase()}; otro clic invierte el orden" type="button" class="inline-flex items-center gap-1 hover:text-text" onclick={() => toggleSort(column.key)} data-testid="sort-{column.key}"
									>{column.label}{#if query.sort?.key === column.key}{#if query.sort.dir === 'asc'}<ChevronUp size={12} strokeWidth={2} />{:else}<ChevronDown size={12} strokeWidth={2} />{/if}{/if}</button
								>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each filtered as task (task.id.value)}
						<tr class="{selectedId === task.id.value ? 'bg-active' : 'hover:bg-hover/60'}" data-testid="table-row" data-task-id={task.id.value} data-selected={selectedId === task.id.value}>
							<td class="max-w-0 truncate border-b border-border py-2 pr-3"><a href={taskHref(task.id.value)} class="font-medium hover:underline" data-tip="{task.title.value} · abrir el detalle" data-testid="table-title">{task.title.value}</a></td>
							<td class="num border-b border-border pr-3 text-[11.5px] text-text-3">{task.github?.issue.toString() ?? 'local'}</td>
							<td class="border-b border-border pr-3"><ColumnChip current={task.kanbanColumn} columns={task.github?.projectConfigId ? (columnsByConfig[task.github.projectConfigId] ?? []) : []} /></td>
							<td class="border-b border-border pr-3 {task.priority.level === 'urgent' ? 'font-medium text-err' : 'text-text-2'}" data-testid="table-priority">{priorityName(task, inbox?.projects ?? [])}</td>
							<td class="num border-b border-border pr-3 {task.estimate === null ? 'text-text-3' : ''}" data-testid="table-estimate">{task.estimate === null ? 'sin estimar' : formatMinutes(task.estimate.minutes)}</td>
							<td class="num border-b border-border pr-3 text-text-2">{ctx.trackedMinutes.get(task.id.value) ? formatMinutes(ctx.trackedMinutes.get(task.id.value) ?? 0) : '—'}</td>
							<td class="border-b border-border pr-3"><PrStack prs={task.linkedPullRequests} taskId={task.id.value} /></td>
							<td class="border-b border-border pr-3 text-text-2">{task.dueDate === null ? '—' : dueLabel(task.dueDate.iso)}</td>
							<td class="border-b border-border">{#each task.details.assignees.slice(0, 2) as login (login)}<Avatar {login} />{/each}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<div class="mt-3" data-testid="roadmap">
				<div class="grid grid-cols-[260px_1fr] border-b border-border-strong pb-1 text-[11px] text-text-3">
					<span>Tarea</span>
					<div class="grid grid-cols-6">
						{#each [0, 1, 2, 3, 4, 5] as week (week)}
							<span class="border-l border-border pl-1.5">sem. {new Date(weekStart + week * 7 * DAY).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span>
						{/each}
					</div>
				</div>
				{#each dated as task (task.id.value)}
					{@const b = bar(task)}
					<div class="grid grid-cols-[260px_1fr] items-center border-b border-border py-1.5" data-testid="roadmap-row" data-task-id={task.id.value}>
						<a href={taskHref(task.id.value)} class="truncate pr-3 text-[12.5px] hover:underline" data-tip="{task.title.value} · abrir el detalle">{task.title.value}</a>
						<div class="relative h-5">
							<div
								class="absolute top-0.5 h-4 rounded-sm {task.isCompleted ? 'bg-ok/40' : 'bg-accent-solid/80'}"
								style="left: {b.left}%; width: {b.width}%"
								data-tip="{task.title.value} · vence {dueLabel(task.dueDate!.iso)}"
								data-testid="roadmap-bar"
							></div>
						</div>
					</div>
				{/each}
				{#if undated.length > 0}
					<p class="mt-3 text-xs text-text-3" data-testid="roadmap-undated">{undated.length} {undated.length === 1 ? 'tarea' : 'tareas'} sin fecha límite (ponla en el detalle para verla aquí).</p>
				{/if}
			</div>
		{/if}
		{#if error !== null}
			<p class="mt-4 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="inbox-error">{error}</p>
		{/if}
	</div>

	{#if selectedTasks.length > 0}
		<div class="nx-toast-in absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-inv-bg px-3 py-2 text-[12.5px] text-inv-text shadow-2" data-testid="selection-bar">
			<span class="num font-medium" data-testid="selection-count">{selectedTasks.length} seleccionadas</span>
			<span class="h-4 w-px bg-inv-text/20"></span>
			{#if batchColumns.length > 0}
				<select
					class="h-7 rounded-md bg-inv-text/10 px-2 text-[12.5px] text-inv-text"
					aria-label="Mover a columna"
					onchange={(e) => {
						const optionId = e.currentTarget.value;
						if (optionId !== '') void batch((ids) => moveMany(ids, optionId), `${selectedTasks.length} tareas movidas`);
					}}
					data-testid="batch-move"
				>
					<option value="">Mover a…</option>
					{#each batchColumns as column (column.optionId)}<option value={column.optionId}>{column.name}</option>{/each}
				</select>
			{/if}
			<button data-tip="Planificar para hoy las tareas seleccionadas" type="button" class="inline-flex h-7 items-center gap-1.5 rounded-md px-2 hover:bg-inv-text/10" onclick={() => batch((ids) => planForDay(ids, null), `${selectedTasks.length} tareas planificadas hoy`)} data-testid="batch-plan">Planificar hoy</button>
			<button data-tip="Marcar como hechas las tareas seleccionadas (se puede deshacer)" type="button" class="inline-flex h-7 items-center gap-1.5 rounded-md px-2 hover:bg-inv-text/10" onclick={() => batch((ids) => completeMany(ids), null)} data-testid="batch-complete">Completar</button>
			<button data-tip="Quitar la selección (Esc)" type="button" class="inline-flex h-7 items-center rounded-md px-2 opacity-70 hover:opacity-100" aria-label="Quitar selección (Esc)" onclick={() => (selection = new Set())} data-testid="batch-clear"><X size={13} strokeWidth={2} /></button>
		</div>
	{/if}
</main>
