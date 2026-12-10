<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { ArrowDown, ArrowUp, Bookmark, CalendarDays, ChevronDown, Filter, GripVertical, Inbox as InboxIcon, KanbanSquare, List, MessageSquare, Pause, Play, Plus, RotateCcw, Search, Table2, WifiOff, X } from '@lucide/svelte';
	import { columnTone } from '../../ui/tones';
	import { syncAllProjects, syncStatus } from '../../ui/sync-status.svelte';
	import { formatTime } from '../../ui/format';
	import { dragSource, dropZone } from '../../ui/pointer-drag';
	import { editTask, toggleTaskTimer } from '../../ui/task-actions';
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
	/** Grupos plegados de la Lista, por clave. */
	let folded = $state<ReadonlySet<string>>(new Set());
	let undatedOpen = $state(true);

	const layout = $derived<InboxLayout>(((['list', 'table', 'roadmap'] as const).find((l) => l === page.url.searchParams.get('view')) ?? 'list') as InboxLayout);
	const query = $derived(parseQuery(page.url.search));
	const ctx = $derived({ plannedToday: inbox?.plannedToday ?? new Set<string>(), trackedMinutes: inbox?.trackedMinutes ?? new Map<string, number>() });
	const columnOrder = $derived([...new Set((inbox?.projects ?? []).flatMap((p) => p.columns.map((c) => c.name)))]);
	const filtered = $derived(inbox === null ? [] : sortTasks(applyQuery(inbox.tasks, query, ctx), query.sort, ctx, columnOrder));
	const groups = $derived(groupTasks(filtered, layout === 'list' ? query.groupBy : 'none', columnOrder));
	const options = $derived(filterOptions(inbox?.tasks ?? []));
	const chips = $derived(chipsOf(query));
	const columnsByConfig = $derived(Object.fromEntries((inbox?.projects ?? []).map((p) => [p.id.value, p.columns])));
	/** Suma de lo estimado de unas tareas, como texto («10h 30m»); `null` si ninguna está estimada. */
	const estimatedOf = (tasks: readonly Task[]) => {
		const minutes = tasks.reduce((sum, t) => sum + (t.estimate?.minutes ?? 0), 0);
		return minutes === 0 ? null : formatMinutes(minutes);
	};
	const estimatedTotal = $derived(estimatedOf(layout === 'roadmap' ? filtered.filter((t) => t.dueDate !== null) : filtered));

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

	const visible = $derived(groups.flatMap((g) => (folded.has(g.key) ? [] : g.tasks)));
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
		p: () => {
			if (selectedId !== null) void planForDay([selectedId], null).then((failure) => showToast(failure === null ? { kind: 'info', message: 'Planificada para hoy', action: null } : { kind: 'error', message: errorMessage(failure), action: null }));
		},
		'ctrl+enter': () => {
			if (selectedId !== null) void toggleTaskTimer(selectedId);
		},
		r: () => {
			if (syncStatus.problem !== null) void syncAllProjects();
		},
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
	/** Fecha civil (`YYYY-MM-DD`) del lunes de la semana `week` del roadmap: lo que recibe una tarea soltada ahí. */
	const weekDate = (week: number) => {
		const d = new Date(weekStart + week * 7 * DAY);
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	const thisWeek = 0;
	async function dropOnWeek(taskId: string, week: number) {
		const failure = await editTask(taskId, { dueDate: weekDate(week) });
		if (failure !== null) showToast({ kind: 'error', message: errorMessage(failure), action: null });
	}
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

	const segment = (active: boolean, small = false) =>
		`inline-flex ${small ? 'h-[22px]' : 'h-[26px]'} items-center gap-1.5 rounded-md border px-[9px] text-[12.5px] ${active ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}`;
	const chipButton = 'nx-btn nx-btn-secondary nx-btn-sm';
	const SORTABLE: { key: SortKey; label: string; width: string; right?: boolean }[] = [
		{ key: 'title', label: 'Título', width: '' },
		{ key: 'issue', label: 'Repo · nº', width: 'w-[124px]' },
		{ key: 'column', label: 'Columna', width: 'w-[112px]' },
		{ key: 'priority', label: 'Prioridad', width: 'w-[108px]' },
		{ key: 'estimate', label: 'Estimado', width: 'w-[88px]', right: true },
		{ key: 'tracked', label: 'Imputado', width: 'w-[76px]', right: true },
		{ key: 'pr', label: 'PR', width: 'w-[88px]' },
		{ key: 'due', label: 'Límite', width: 'w-[84px]' },
		{ key: 'assignee', label: '', width: 'w-[60px]', right: true }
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
	<div class="flex flex-none items-center gap-3 px-5 pt-3.5 pb-2.5">
		<h1 class="flex items-center gap-2 text-lg font-semibold tracking-[-0.015em]"><InboxIcon size={18} strokeWidth={1.75} aria-hidden="true" />Bandeja</h1>
		<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="group" aria-label="Vista">
			<a href="/kanban" class={segment(false)} data-tip="Ver el Kanban (V K)" data-testid="layout-kanban"><KanbanSquare size={14} strokeWidth={1.75} aria-hidden="true" />Kanban <span class="num ml-px text-[10px] text-text-3">V K</span></a>
			<button data-tip="Ver la Bandeja como lista (V L)" type="button" class={segment(layout === 'list')} aria-pressed={layout === 'list'} onclick={() => navigate({ layout: 'list' })} data-testid="layout-list"
				><List size={14} strokeWidth={1.75} aria-hidden="true" />Lista <span class="num ml-px text-[10px] text-text-3">V L</span></button
			>
			<button data-tip="Ver la Bandeja como tabla (V T)"
				type="button"
				class={segment(layout === 'table' || layout === 'roadmap')}
				aria-pressed={layout === 'table' || layout === 'roadmap'}
				onclick={() => navigate({ layout: 'table' })}
				data-testid="layout-table"><Table2 size={14} strokeWidth={1.75} aria-hidden="true" />Tabla <span class="num ml-px text-[10px] text-text-3">V T</span></button
			>
		</div>
		{#if layout === 'table' || layout === 'roadmap'}
			<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="group" aria-label="Tabla o roadmap">
				<button data-tip="Ver la Bandeja como tabla (V T)" type="button" class={segment(layout === 'table', true)} aria-pressed={layout === 'table'} onclick={() => navigate({ layout: 'table' })} data-testid="layout-table-grid">Tabla <span class="num ml-px text-[10px] text-text-3">V T</span></button>
				<button data-tip="Ver las tareas con fecha límite sobre el calendario (V R)" type="button" class={segment(layout === 'roadmap', true)} aria-pressed={layout === 'roadmap'} onclick={() => navigate({ layout: 'roadmap' })} data-testid="layout-roadmap">Roadmap <span class="num ml-px text-[10px] text-text-3">V R</span></button>
			</div>
		{/if}
		<div class="flex-1"></div>
		{#if savingName === null}
			<button data-tip="Guardar la búsqueda, los filtros y la vista con un nombre; aparece en la barra lateral" type="button" class="nx-btn nx-btn-secondary" onclick={() => (savingName = '')} data-testid="view-save"><Bookmark size={14} strokeWidth={1.75} aria-hidden="true" />Guardar vista</button>
		{:else}
			<form class="flex items-center gap-1.5" onsubmit={saveView}>
				<!-- svelte-ignore a11y_autofocus -->
				<input
					autofocus
					bind:value={savingName}
					placeholder="Nombre de la vista…"
					aria-label="Nombre de la vista"
					class="nx-field nx-field-sm w-48"
					onkeydown={(e) => {
						if (e.key === 'Escape') savingName = null;
					}}
					data-testid="view-name"
				/>
				<button data-tip="Guardar la vista con este nombre" type="submit" class="nx-btn nx-btn-primary" data-testid="view-save-confirm">Guardar</button>
			</form>
		{/if}
	</div>

	<div class="flex flex-none flex-wrap items-center gap-2 border-b border-border px-5 pb-2.5" data-testid="filter-bar">
		<div class="relative">
			<button data-tip="Añadir un filtro: repositorio, label, persona, columna, estado de la PR…" type="button" class="nx-btn nx-btn-ghost nx-btn-sm" onclick={() => (filterMenu = filterMenu === null ? 'root' : null)} aria-expanded={filterMenu !== null} data-testid="filter-add"
				><Plus size={13} strokeWidth={1.75} aria-hidden="true" />Filtro</button
			>
			{#if filterMenu !== null}
				<div class="nx-palette-in absolute top-7 left-0 z-30 flex min-w-[220px] flex-col rounded-lg border border-border-strong bg-elevated p-1 text-[12.5px] shadow-1" data-testid="filter-menu">
					{#if filterMenu === 'root'}
						{#each Object.keys(FILTER_LABEL) as kind (kind)}
							{@const k = kind as FilterKind}
							{#if options[k].length > 0}
								<button data-tip="Filtrar por {FILTER_LABEL[k].toLowerCase()}" type="button" class="flex h-7 items-center rounded-[5px] px-2 text-left text-text-2 hover:bg-active hover:text-text" onclick={() => (filterMenu = k)} data-testid="filter-kind" data-kind={k}
									>{FILTER_LABEL[k]}</button
								>
							{/if}
						{/each}
						<div class="my-1 border-t border-border"></div>
						{#each OTHER_FILTERS as other (other.testId)}
							<button data-tip="Activar o quitar el filtro «{other.label}»"
								type="button"
								class="flex h-7 items-center rounded-[5px] px-2 text-left text-text-2 hover:bg-active hover:text-text"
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
							<label class="flex h-7 cursor-pointer items-center gap-2 rounded-[5px] px-2 hover:bg-active">
								<input type="checkbox" checked={active} onchange={() => navigate({ query: toggleValue(query, kind, value) })} data-testid="filter-option" data-kind={kind} data-value={value} />
								<span>{valueLabel(kind, value)}</span>
							</label>
						{/each}
					{/if}
				</div>
			{/if}
		</div>
		{#each chips as chip (chip.id)}
			<span class="inline-flex h-6 items-center gap-1.5 rounded-md border border-accent/40 bg-accent-bg pl-2 text-xs text-accent" data-testid="filter-chip" data-kind={chip.id}>
				<span class="text-text-3">{chip.label}</span><span data-testid="filter-chip-value">{chip.value}</span>
				<button data-tip="Quitar este filtro"
					type="button"
					class="mr-[3px] inline-flex size-[18px] items-center justify-center rounded-sm text-text-3 hover:bg-hover hover:text-text"
					aria-label="Quitar filtro {chip.label}"
					onclick={() => navigate({ query: chip.remove(query) })}
					data-testid="filter-chip-remove"><X size={12} strokeWidth={2} /></button
				>
			</span>
		{/each}
		<label class="flex h-[26px] w-[220px] items-center gap-1.5 rounded-md border border-control bg-surface px-2.5 text-text-3 focus-within:border-accent-solid">
			<Search size={14} strokeWidth={1.75} aria-hidden="true" />
			<input
				bind:this={searchInput}
				value={query.text}
				oninput={(e) => navigate({ query: { ...query, text: e.currentTarget.value } })}
				placeholder="Buscar en la vista…"
				aria-label="Buscar en la vista"
				class="min-w-0 flex-1 bg-transparent text-[12.5px] text-text outline-none placeholder:text-text-3"
				data-testid="inbox-search"
			/>
			<Kbd keys={['/']} />
		</label>
		<div class="flex-1"></div>
		<span class="text-xs text-text-3"
			><span data-testid="inbox-count">{layout === 'roadmap' ? `${dated.length} con fecha` : `${filtered.length} tareas`}</span>{#if estimatedTotal !== null}
				· <span class="num text-text-2" data-testid="inbox-estimated">{estimatedTotal}</span> estimadas{/if}</span
		>
		{#if layout === 'list'}
			<label class="flex items-center gap-1.5 text-xs text-text-3" data-tip="Agrupar la lista por columna, repositorio, prioridad o persona">
				<span class="sr-only">Agrupar</span>
				<select
					class="h-[26px] rounded-md border border-border bg-surface px-1.5 text-xs text-text-2"
					value={query.groupBy}
					onchange={(e) => navigate({ query: { ...query, groupBy: e.currentTarget.value as GroupBy } })}
					aria-label="Agrupar por"
					data-testid="inbox-group">{#each Object.entries(GROUP_LABEL) as [value, label] (value)}<option {value}>Por {label.toLowerCase()}</option>{/each}</select
				>
			</label>
			<DensityToggle view="inbox" />
		{/if}
	</div>

	{#if syncStatus.problem !== null}
		<div class="flex-none px-5 pt-3">
			<div class="flex items-center gap-3 rounded-lg bg-err-bg px-3.5 py-2.5 text-[12.5px]" role="alert" data-testid="inbox-sync-error">
				<WifiOff size={18} strokeWidth={1.75} class="flex-none text-err" aria-hidden="true" />
				<div class="flex min-w-0 flex-1 flex-col">
					<span class="font-semibold">No se pudo sincronizar con GitHub</span>
					<span class="text-text-2"
						>{syncStatus.problem}.{syncStatus.lastRunAt === null ? '' : ` Muestro la copia de las ${formatTime(syncStatus.lastRunAt)}.`} Los cambios de columna y prioridad se envían al reconectar.</span
					>
				</div>
				<button type="button" class="nx-btn nx-btn-secondary" data-tip="Volver a sincronizar con GitHub ahora (R)" onclick={() => syncAllProjects()}
					><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />Reintentar <Kbd keys={['R']} /></button
				>
			</div>
		</div>
	{/if}

	<div class="min-h-0 flex-1 overflow-auto" data-testid="inbox-{layout}">
		{#if inbox === null}
			<div data-testid="inbox-loading">
				{#each [46, 63, 55, 50, 58, 41] as width, i (i)}
					<div class="flex h-9 items-center gap-2.5 border-b border-border pr-3.5 pl-7">
						<span class="nx-skeleton size-4"></span><span class="nx-skeleton h-[11px]" style="width: {width}%"></span><span class="flex-1"></span><span class="nx-skeleton h-[18px] w-[100px]"></span><span class="nx-skeleton h-[11px] w-[52px]"></span><span class="nx-skeleton size-7 rounded-full"></span>
					</div>
				{/each}
			</div>
		{:else if filtered.length === 0 && layout !== 'roadmap'}
			{@const filteredOut = chips.length > 0 || query.text !== ''}
			<div class="mx-auto mt-14 flex max-w-[360px] flex-col items-center gap-2.5 px-6 py-8 text-center" data-testid="inbox-empty">
				<span class="inline-flex size-11 items-center justify-center rounded-[10px] bg-hover text-text-2">{#if filteredOut}<Filter size={22} strokeWidth={1.75} aria-hidden="true" />{:else}<InboxIcon size={22} strokeWidth={1.75} aria-hidden="true" />{/if}</span>
				<p class="text-sm font-semibold">{filteredOut ? 'Ninguna tarea coincide con los filtros' : 'No hay tareas abiertas'}</p>
				<p class="text-[12.5px] leading-normal text-text-2">
					{filteredOut ? 'Los filtros se combinan: todos tienen que cumplirse. Quita uno para ampliar la búsqueda.' : 'Conecta un Project en Ajustes o crea una tarea local en Hoy.'}
				</p>
				<div class="mt-1 flex gap-2">
					{#if filteredOut}
						<button data-tip="Quitar todos los filtros y la búsqueda" type="button" class="nx-btn nx-btn-primary" onclick={() => navigate({ query: clearFilters(query) })} data-testid="inbox-clear"><X size={14} strokeWidth={1.75} aria-hidden="true" />Quitar filtros</button>
					{:else}
						<a href="/" class="nx-btn nx-btn-primary" data-tip="Ir a Hoy (Alt 1)"><Plus size={14} strokeWidth={1.75} aria-hidden="true" />Crear una tarea en Hoy</a>
					{/if}
				</div>
			</div>
		{:else if layout === 'list'}
			{#each groups as group (group.key)}
				{@const isFolded = folded.has(group.key)}
				{@const groupEstimate = estimatedOf(group.tasks)}
				<section>
					<h2 class="flex h-8 items-center gap-2 border-y border-border bg-bg px-3.5 text-[12.5px] font-semibold" data-testid="inbox-group-header">
						<button
							type="button"
							class="inline-flex size-5 items-center justify-center rounded-sm text-text-3 hover:bg-hover hover:text-text"
							aria-expanded={!isFolded}
							aria-label="{isFolded ? 'Desplegar' : 'Plegar'} {group.label}"
							data-tip="{isFolded ? 'Desplegar' : 'Plegar'} el grupo"
							onclick={() => {
								const next = new Set(folded);
								if (isFolded) next.delete(group.key);
								else next.add(group.key);
								folded = next;
							}}
							data-testid="inbox-group-toggle"><ChevronDown size={14} strokeWidth={1.75} class={isFolded ? '-rotate-90' : ''} /></button
						>
						{#if query.groupBy === 'column'}<span class="size-2 flex-none rounded-full" style="background: {columnTone(group.key === '' ? null : group.label)}" aria-hidden="true"></span>{/if}
						<span data-testid="inbox-group-name">{group.label}</span>
						<span class="num text-[11.5px] font-normal text-text-3">{group.tasks.length}</span>
						<span class="flex-1"></span>
						{#if groupEstimate !== null}<span class="text-[11.5px] font-normal text-text-3">estimado <span class="num text-text-2">{groupEstimate}</span></span>{/if}
					</h2>
					{#if !isFolded}
						<ul>
							{#each group.tasks as task (task.id.value)}
								{@const mainPr = task.linkedPullRequests.find((p) => p.isActive) ?? task.linkedPullRequests[0] ?? null}
								{@const comfortable = density === 'comfortable'}
								{@const isSelected = selectedId === task.id.value}
								{@const running = timer.running?.taskId === task.id.value}
								{@const tracked = ctx.trackedMinutes.get(task.id.value) ?? 0}
								<li
									class="group flex items-center border-b border-border {comfortable ? 'min-h-[60px] gap-3 py-2 pr-3 pl-1' : 'h-8 gap-2.5 pr-3.5 pl-3 text-[13px]'} {isSelected
										? comfortable
											? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]'
											: 'bg-active shadow-[inset_2px_0_0_var(--nx-accent-solid)]'
										: 'hover:bg-hover'} {task.isCompleted ? 'opacity-60' : ''}"
									data-testid="inbox-row"
									data-density={density}
									data-task-id={task.id.value}
									data-selected={isSelected}
								>
									{#if comfortable}<span class="flex w-4 flex-none justify-center text-text-3 invisible" aria-hidden="true"><GripVertical size={14} strokeWidth={1.75} /></span>{/if}
									<input
										type="checkbox"
										class="{comfortable ? 'size-[18px]' : 'size-4'} cursor-pointer"
										aria-label="Seleccionar {task.title.value}"
										checked={selection.has(task.id.value)}
										onchange={() => toggleSelected(task.id.value)}
										data-testid="row-select"
									/>
									{#if comfortable}
										<div class="flex min-w-0 flex-1 flex-col gap-[5px]">
											<div class="flex min-w-0 items-center gap-2">
												<PriorityGlyph level={task.priority.level} name={priorityName(task, inbox?.projects ?? [])} onlyHigh />
												<a href={taskHref(task.id.value)} class="truncate text-[15px] leading-[22px] font-medium tracking-[-0.005em] hover:underline {task.isCompleted ? 'text-text-3 line-through' : ''}" data-tip="{task.title.value} · abrir el detalle" data-testid="inbox-title">{task.title.value}</a>
											</div>
											<div class="flex min-w-0 items-center gap-2 overflow-hidden text-xs whitespace-nowrap text-text-3" data-testid="inbox-line2">
												<span class="num flex-none text-[11.5px]">{task.github?.issue.toString() ?? 'local'}</span>
												<ColumnChip current={task.kanbanColumn} columns={[]} onMove={null} />
												{#each task.details.labels.slice(0, 2) as label (label.name)}<LabelChip {label} />{/each}
												{#if task.details.assignees.length > 0}
													<span class="flex flex-none items-center">{#each task.details.assignees.slice(0, 2) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}</span>
												{/if}
												{#if mainPr !== null}<span class="flex flex-none items-center gap-1.5"><PrBadge pr={mainPr} taskId={task.id.value} showState />{#if mainPr.checks}<ChecksBadge checks={mainPr.checks} />{/if}</span>{/if}
												{#if task.details.commentCount > 0}<span class="num inline-flex flex-none items-center gap-[3px] text-[11.5px]"><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" />{task.details.commentCount}</span>{/if}
											</div>
										</div>
										<div class="flex w-16 flex-none justify-end {isSelected ? 'visible' : 'invisible group-hover:visible group-focus-within:visible'}">
											<button
												type="button"
												class="nx-btn nx-btn-ghost nx-btn-sm"
												data-tip="Planificar para hoy (P)"
												onclick={() => planForDay([task.id.value], null).then((failure) => showToast(failure === null ? { kind: 'info', message: 'Planificada para hoy', action: null } : { kind: 'error', message: errorMessage(failure), action: null }))}
												data-testid="inbox-plan">+ día <Kbd keys={['P']} /></button
											>
										</div>
										<div class="flex w-[84px] flex-none flex-col items-end gap-px">
											{@render estimate(task, true)}
											<span class="text-[11px] text-text-3">{task.estimate === null ? 'sin estimar' : 'estimado'}</span>
										</div>
										<div class="flex w-[84px] flex-none flex-col items-end gap-px">
											<span class="num text-[12.5px] {tracked === 0 ? 'text-text-3' : 'text-text-2'}" data-testid="inbox-tracked">{tracked === 0 ? '—' : formatMinutes(tracked)}</span>
											<span class="text-[11px] text-text-3">{tracked === 0 ? 'sin imputar' : 'imputado'}</span>
										</div>
										<button
											data-tip={running ? 'Pausar el cronómetro de esta tarea (Ctrl .)' : 'Cronometrar esta tarea (Ctrl ↵)'}
											type="button"
											class="inline-flex size-8 flex-none items-center justify-center rounded-full border {running ? 'border-transparent bg-ok/18 text-ok' : 'border-border-strong text-text-2 hover:bg-hover'}"
											aria-label={running ? 'Pausar cronómetro' : 'Iniciar cronómetro'}
											onclick={() => toggleTaskTimer(task.id.value)}
											data-testid="inbox-timer">{#if running}<Pause size={14} strokeWidth={2} />{:else}<Play size={14} strokeWidth={2} />{/if}</button
										>
									{:else}
										<span class="flex w-[34px] flex-none"><PriorityGlyph level={task.priority.level} name={priorityName(task, inbox?.projects ?? [])} /></span>
										<span class="num w-[108px] flex-none truncate text-[11.5px] text-text-3">{task.github?.issue.toString() ?? 'local'}</span>
										<a href={taskHref(task.id.value)} class="min-w-0 flex-1 truncate font-medium hover:underline {task.isCompleted ? 'text-text-3 line-through' : ''}" data-tip="{task.title.value} · abrir el detalle" data-testid="inbox-title">{task.title.value}</a>
										{#if task.details.labels.length > 0}
											<span class="flex flex-none items-center gap-1">{#each task.details.labels.slice(0, 3) as label (label.name)}<LabelChip {label} />{/each}</span>
										{/if}
										<div class="flex w-[84px] flex-none items-center justify-end gap-1.5">{#if mainPr !== null}<PrBadge pr={mainPr} taskId={task.id.value} />{#if mainPr.checks}<ChecksBadge checks={mainPr.checks} showCount={false} />{/if}{/if}</div>
										<div class="w-[34px] flex-none text-right text-[11px] text-text-3">
											{#if task.details.commentCount > 0}<span class="inline-flex items-center gap-[3px]"><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" /><span class="num">{task.details.commentCount}</span></span>{/if}
										</div>
										<div class="flex w-[56px] flex-none justify-end">{@render estimate(task, false)}</div>
										<div class="flex w-[22px] flex-none justify-end">{#if task.details.assignees[0] !== undefined}<Avatar login={task.details.assignees[0]} />{/if}</div>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}
				</section>
			{/each}
		{:else if layout === 'table'}
			<table class="w-full table-fixed border-separate border-spacing-0 text-[12.5px]" data-testid="inbox-table">
				<thead>
					<tr>
						{#each SORTABLE as column, i (column.key)}
							{@const sorted = query.sort?.key === column.key}
							<th
								class="sticky top-0 z-10 h-[30px] border-b border-border bg-bg text-[11.5px] font-medium {column.width} {i === 0 ? 'pl-5' : ''} {i === SORTABLE.length - 1 ? 'pr-5' : 'pr-3'} {column.right ? 'text-right' : 'text-left'} {sorted ? 'text-text' : 'text-text-3'}"
								aria-sort={sorted ? (query.sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
							>
								{#if column.label !== ''}
									<button data-tip="Ordenar por {column.label.toLowerCase()}; otro clic invierte el orden" type="button" class="inline-flex items-center gap-1 hover:text-text" onclick={() => toggleSort(column.key)} data-testid="sort-{column.key}"
										>{column.label}{#if sorted}{#if query.sort!.dir === 'asc'}<ArrowUp size={11} strokeWidth={2} />{:else}<ArrowDown size={11} strokeWidth={2} />{/if}{/if}</button
									>
								{/if}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each filtered as task (task.id.value)}
						{@const isSelected = selectedId === task.id.value}
						{@const tracked = ctx.trackedMinutes.get(task.id.value) ?? 0}
						<tr class="h-9 {isSelected ? 'bg-active outline-2 -outline-offset-2 outline-accent-solid' : 'hover:bg-hover'}" data-testid="table-row" data-task-id={task.id.value} data-selected={isSelected}>
							<td class="truncate border-b border-border pr-3 pl-5"><a href={taskHref(task.id.value)} class="text-[13px] font-medium hover:underline" data-tip="{task.title.value} · abrir el detalle" data-testid="table-title">{task.title.value}</a></td>
							<td class="num truncate border-b border-border pr-3 text-[11.5px] text-text-3">{task.github?.issue.toString() ?? 'local'}</td>
							<td class="border-b border-border pr-3"><ColumnChip current={task.kanbanColumn} columns={task.github?.projectConfigId ? (columnsByConfig[task.github.projectConfigId] ?? []) : []} /></td>
							<td class="border-b border-border pr-3" data-testid="table-priority">
								{#if task.priority.level === 'none'}<span class="text-[11.5px] text-text-3">Sin prioridad</span>{:else}<PriorityGlyph level={task.priority.level} name={priorityName(task, inbox?.projects ?? [])} />{/if}
							</td>
							<td class="border-b border-border pr-3 text-right" data-testid="table-estimate">{@render estimate(task, false)}</td>
							<td class="num border-b border-border pr-3 text-right text-xs {tracked === 0 ? 'text-text-3' : 'text-text-2'}">{tracked === 0 ? '—' : formatMinutes(tracked)}</td>
							<td class="border-b border-border pr-3"><PrStack prs={task.linkedPullRequests} taskId={task.id.value} width={84} /></td>
							<td class="num border-b border-border pr-3 text-[11.5px] text-text-3">{task.dueDate === null ? '—' : dueLabel(task.dueDate.iso)}</td>
							<td class="border-b border-border pr-5"><span class="flex justify-end">{#each task.details.assignees.slice(0, 2) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}</span></td>
						</tr>
					{/each}
				</tbody>
			</table>
		{:else}
			<div data-testid="roadmap">
				<div class="flex h-[30px] items-center border-b border-border bg-bg text-[11.5px] font-medium text-text-3">
					<span class="w-[300px] flex-none px-5">Tarea</span>
					{#each [0, 1, 2, 3, 4, 5] as week (week)}
						<span
							class="w-[120px] flex-none border-l border-border px-2.5 {week === thisWeek ? 'font-semibold text-accent' : ''} data-[drop-over=true]:bg-accent-bg"
							use:dropZone={{ onDrop: (dragged) => dropOnWeek(dragged, week), accepts: () => true }}
							data-testid="roadmap-week"
							data-week={week}>sem. {new Date(weekStart + week * 7 * DAY).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}</span
						>
					{/each}
				</div>
				{#if dated.length === 0}
					<div class="mx-auto mt-10 flex max-w-[360px] flex-col items-center gap-2.5 px-6 py-6 text-center" data-testid="roadmap-empty">
						<span class="inline-flex size-11 items-center justify-center rounded-[10px] bg-hover text-text-2"><CalendarDays size={22} strokeWidth={1.75} aria-hidden="true" /></span>
						<p class="text-sm font-semibold">Ninguna tarea tiene fecha límite</p>
						<p class="text-[12.5px] leading-normal text-text-2">El roadmap muestra las tareas con fecha límite por semanas. Arrastra una desde «Sin fecha límite» a su semana o ponla en el detalle.</p>
					</div>
				{/if}
				{#each dated as task (task.id.value)}
					{@const b = bar(task)}
					{@const tone = columnTone(task.kanbanColumn?.name ?? null)}
					<div class="flex h-[34px] items-center border-b border-border" data-testid="roadmap-row" data-task-id={task.id.value}>
						<span class="flex w-[300px] flex-none items-center gap-2 truncate px-5">
							{#if task.github !== null}<span class="num flex-none text-[11px] text-text-3">#{task.github.issue.number.value}</span>{/if}
							<a href={taskHref(task.id.value)} class="truncate text-[12.5px] font-medium hover:underline" data-tip="{task.title.value} · abrir el detalle">{task.title.value}</a>
						</span>
						<div class="relative h-full w-[720px] flex-none" style="background: repeating-linear-gradient(90deg, transparent 0 119px, var(--nx-border) 119px 120px)">
							<div
								class="num absolute top-[7px] flex h-5 items-center overflow-hidden rounded-[5px] border px-2 text-[11px] font-medium whitespace-nowrap text-text {task.isCompleted ? 'opacity-60' : ''}"
								style="left: {b.left}%; width: {b.width}%; background: color-mix(in srgb, {tone} 24%, transparent); border-color: color-mix(in srgb, {tone} 55%, transparent)"
								data-tip="{task.title.value} · vence {dueLabel(task.dueDate!.iso)}"
								data-testid="roadmap-bar">{task.github?.issue.toString() ?? ''}</div
							>
						</div>
					</div>
				{/each}
			</div>
		{/if}
		{#if error !== null}
			<p class="mx-5 mt-4 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="inbox-error">{error}</p>
		{/if}
	</div>

	{#if layout === 'roadmap' && inbox !== null}
		<section class="flex-none border-t border-border bg-surface" data-testid="roadmap-undated">
			<div class="flex h-[34px] items-center gap-2 px-5">
				<button type="button" class="inline-flex size-5 items-center justify-center rounded-sm text-text-3 hover:bg-hover hover:text-text" aria-expanded={undatedOpen} aria-label="Plegar o desplegar «Sin fecha límite»" data-tip="Plegar o desplegar" onclick={() => (undatedOpen = !undatedOpen)}
					><ChevronDown size={14} strokeWidth={1.75} class={undatedOpen ? '' : '-rotate-90'} /></button
				>
				<span class="text-[12.5px] font-semibold">Sin fecha límite</span>
				<span class="num text-[11.5px] text-text-3" data-testid="roadmap-undated-count">{undated.length}</span>
				<span class="flex-1"></span>
				<span class="text-xs text-text-3">Arrástralas a una semana para darles fecha</span>
			</div>
			{#if undatedOpen && undated.length > 0}
				<div class="flex max-h-28 flex-wrap gap-1.5 overflow-auto px-5 pt-0.5 pb-3">
					{#each undated as task (task.id.value)}
						<span
							class="inline-flex h-[26px] max-w-[240px] items-center gap-1.5 rounded-md border border-dashed border-border-strong px-[9px] text-xs text-text-2"
							use:dragSource={{ id: task.id.value }}
							data-tip="Arrastra «{task.title.value}» a una semana para darle fecha límite"
							data-testid="roadmap-undated-chip"
							data-task-id={task.id.value}><GripVertical size={12} strokeWidth={1.75} class="flex-none" aria-hidden="true" /><span class="truncate">{task.title.value}</span></span
						>
					{/each}
				</div>
			{/if}
		</section>
	{:else if layout !== 'roadmap'}
		<footer class="flex h-8 flex-none items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3" data-testid="inbox-shortcuts">
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['J', 'K']} /> moverse</span>
			<span class="inline-flex items-center gap-1.5"><Kbd keys={['↵']} /> detalle</span>
			{#if layout === 'list'}
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['Espacio']} /> seleccionar</span>
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['P']} /> planificar hoy</span>
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['Ctrl', '↵']} /> cronómetro</span>
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['V', 'D']} /> densidad</span>
			{:else}
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['/']} /> buscar</span>
			{/if}
		</footer>
	{/if}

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

{#snippet estimate(task: Task, big: boolean)}
	{#if task.estimate === null}
		<span class="inline-flex h-5 items-center rounded-sm border border-dashed border-warn px-[7px] text-[11px] font-medium whitespace-nowrap text-warn" data-testid="inbox-estimate">sin estimar</span>
	{:else}
		<span class="num {big ? 'text-sm font-semibold' : 'text-[12.5px] font-medium'}" data-testid="inbox-estimate">{formatMinutes(task.estimate.minutes)}</span>
	{/if}
{/snippet}
