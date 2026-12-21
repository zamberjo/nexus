import type { Task } from '#core/domain/task/task';
import type { PullRequestState } from '#core/domain/task/linked-pull-request';
import { PR_STATE_LABEL } from './tones';
import { t } from './i18n';

/**
 * Consulta de la Bandeja: filtros combinables (AND entre tipos, OR dentro de
 * cada tipo), búsqueda, agrupación y orden. Vive en la URL (`?repo=…&label=…`)
 * para que cambiar entre Lista, Tabla y Roadmap la conserve, y es lo que se
 * guarda en una vista guardada.
 */
export const GROUP_BY = ['none', 'column', 'repo', 'priority', 'assignee'] as const;
export type GroupBy = (typeof GROUP_BY)[number];
export const SORT_KEYS = ['title', 'issue', 'column', 'priority', 'estimate', 'tracked', 'pr', 'due', 'assignee'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export interface InboxQuery {
	readonly text: string;
	readonly repos: readonly string[];
	readonly labels: readonly string[];
	readonly assignees: readonly string[];
	readonly columns: readonly string[];
	readonly prStates: readonly PullRequestState[];
	/** `true`: solo las planificadas hoy; `false`: solo las no planificadas; `null`: todas. */
	readonly planned: boolean | null;
	readonly unestimated: boolean;
	/** Incluir completadas (por defecto solo abiertas). */
	readonly completed: boolean;
	readonly groupBy: GroupBy;
	readonly sort: { readonly key: SortKey; readonly dir: 'asc' | 'desc' } | null;
}

export const EMPTY_QUERY: InboxQuery = {
	text: '',
	repos: [],
	labels: [],
	assignees: [],
	columns: [],
	prStates: [],
	planned: null,
	unestimated: false,
	completed: false,
	groupBy: 'column',
	sort: null
};

/** Contexto que dan los datos de la Bandeja y no la tarea. */
export interface InboxContext {
	readonly plannedToday: ReadonlySet<string>;
	readonly trackedMinutes: ReadonlyMap<string, number>;
}

const PR_STATES: readonly PullRequestState[] = ['draft', 'open', 'in_review', 'merged', 'closed'];
const PRIORITY_RANK: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1, none: 0 };
export const PRIORITY_LABEL: Record<string, string> = {
	urgent: t('labels.priority.urgent'),
	high: t('labels.priority.high'),
	medium: t('labels.priority.medium'),
	low: t('labels.priority.low'),
	none: t('labels.priority.none')
};

const ALL = t('inbox.group.all');
const LOCAL_TASKS = t('inbox.group.localTasks');
const NO_COLUMN = t('inbox.group.noColumn');
const UNASSIGNED = t('inbox.group.unassigned');

const list = (params: URLSearchParams, key: string) => params.getAll(key).filter((v) => v !== '');

export function parseQuery(search: string): InboxQuery {
	const p = new URLSearchParams(search);
	const groupBy = GROUP_BY.find((g) => g === p.get('group')) ?? EMPTY_QUERY.groupBy;
	const sortKey = SORT_KEYS.find((k) => k === p.get('sort'));
	const planned = p.get('planned');
	return {
		text: p.get('q') ?? '',
		repos: list(p, 'repo'),
		labels: list(p, 'label'),
		assignees: list(p, 'assignee'),
		columns: list(p, 'column'),
		prStates: list(p, 'pr').filter((s): s is PullRequestState => PR_STATES.some((x) => x === s)),
		planned: planned === '1' ? true : planned === '0' ? false : null,
		unestimated: p.get('unestimated') === '1',
		completed: p.get('completed') === '1',
		groupBy,
		sort: sortKey === undefined ? null : { key: sortKey, dir: p.get('dir') === 'desc' ? 'desc' : 'asc' }
	};
}

/** Representación estable (mismo orden de claves), sin los valores por defecto. */
export function serializeQuery(q: InboxQuery): string {
	const p = new URLSearchParams();
	if (q.text.trim() !== '') p.set('q', q.text.trim());
	for (const [key, values] of [
		['repo', q.repos],
		['label', q.labels],
		['assignee', q.assignees],
		['column', q.columns],
		['pr', q.prStates]
	] as const) {
		for (const v of values) p.append(key, v);
	}
	if (q.planned !== null) p.set('planned', q.planned ? '1' : '0');
	if (q.unestimated) p.set('unestimated', '1');
	if (q.completed) p.set('completed', '1');
	if (q.groupBy !== EMPTY_QUERY.groupBy) p.set('group', q.groupBy);
	if (q.sort !== null) {
		p.set('sort', q.sort.key);
		if (q.sort.dir === 'desc') p.set('dir', 'desc');
	}
	return p.toString();
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const repoOf = (t: Task) => t.github?.issue.repository.slug.toLowerCase() ?? null;

export function applyQuery(tasks: readonly Task[], q: InboxQuery, ctx: InboxContext): Task[] {
	const needle = fold(q.text.trim());
	return tasks.filter((t) => {
		if (!q.completed && t.isCompleted) return false;
		if (needle !== '' && !fold(`${t.title.value} ${t.github?.issue.toString() ?? ''}`).includes(needle)) return false;
		if (q.repos.length > 0 && !q.repos.some((r) => r.toLowerCase() === repoOf(t))) return false;
		if (q.labels.length > 0 && !t.details.labels.some((l) => q.labels.includes(l.name))) return false;
		if (q.assignees.length > 0 && !t.details.assignees.some((a) => q.assignees.includes(a))) return false;
		if (q.columns.length > 0 && !q.columns.includes(t.kanbanColumn?.name ?? '')) return false;
		if (q.prStates.length > 0 && !t.linkedPullRequests.some((pr) => q.prStates.includes(pr.state))) return false;
		if (q.planned !== null && ctx.plannedToday.has(t.id.value) !== q.planned) return false;
		if (q.unestimated && t.estimate !== null) return false;
		return true;
	});
}

export interface TaskGroup {
	readonly key: string;
	readonly label: string;
	readonly tasks: readonly Task[];
}

/** Agrupa respetando el orden natural de cada criterio (columnas como en GitHub, prioridad de mayor a menor). */
export function groupTasks(tasks: readonly Task[], groupBy: GroupBy, columnOrder: readonly string[]): TaskGroup[] {
	if (groupBy === 'none') return [{ key: 'all', label: ALL, tasks }];
	const keyOf = (t: Task): string[] => {
		switch (groupBy) {
			case 'column':
				return [t.kanbanColumn?.name ?? (t.github === null ? LOCAL_TASKS : NO_COLUMN)];
			case 'repo':
				return [t.github?.issue.repository.slug ?? LOCAL_TASKS];
			case 'priority':
				return [PRIORITY_LABEL[t.priority.level] ?? t.priority.level];
			case 'assignee':
				return t.details.assignees.length === 0 ? [UNASSIGNED] : t.details.assignees.map((a) => `@${a}`);
		}
	};
	const groups = new Map<string, Task[]>();
	for (const task of tasks) for (const key of keyOf(task)) groups.set(key, [...(groups.get(key) ?? []), task]);
	const rank = (key: string): number => {
		if (groupBy === 'column') {
			const i = columnOrder.indexOf(key);
			return i === -1 ? columnOrder.length + (key === NO_COLUMN ? 1 : 2) : i;
		}
		if (groupBy === 'priority') return -(PRIORITY_RANK[Object.keys(PRIORITY_LABEL).find((k) => PRIORITY_LABEL[k] === key) ?? 'none'] ?? 0);
		if (key === LOCAL_TASKS || key === UNASSIGNED) return Number.MAX_SAFE_INTEGER;
		return 0;
	};
	return [...groups.entries()]
		.map(([key, items]) => ({ key, label: key, tasks: items }))
		.sort((a, b) => rank(a.key) - rank(b.key) || a.key.localeCompare(b.key));
}

export function sortTasks(tasks: readonly Task[], sort: InboxQuery['sort'], ctx: InboxContext, columnOrder: readonly string[]): Task[] {
	if (sort === null) return [...tasks];
	const value = (t: Task): string | number => {
		switch (sort.key) {
			case 'title':
				return fold(t.title.value);
			case 'issue':
				return t.github?.issue.toString() ?? '~';
			case 'column': {
				const i = columnOrder.indexOf(t.kanbanColumn?.name ?? '');
				return i === -1 ? Number.MAX_SAFE_INTEGER : i;
			}
			case 'priority':
				return -(PRIORITY_RANK[t.priority.level] ?? 0);
			case 'estimate':
				return t.estimate?.minutes ?? Number.MAX_SAFE_INTEGER;
			case 'tracked':
				return ctx.trackedMinutes.get(t.id.value) ?? 0;
			case 'pr':
				return t.linkedPullRequests[0]?.ref.number.value ?? Number.MAX_SAFE_INTEGER;
			case 'due':
				return t.dueDate?.iso ?? '9999-12-31';
			case 'assignee':
				return t.details.assignees[0] ?? '~';
		}
	};
	const dir = sort.dir === 'asc' ? 1 : -1;
	return [...tasks].sort((a, b) => {
		const va = value(a);
		const vb = value(b);
		return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))) * dir;
	});
}

/** Valores que aparecen en las tareas, para ofrecerlos en "+ Filtro". */
export function filterOptions(tasks: readonly Task[]) {
	const uniq = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
	return {
		repo: uniq(tasks.flatMap((t) => (t.github === null ? [] : [t.github.issue.repository.slug]))),
		label: uniq(tasks.flatMap((t) => t.details.labels.map((l) => l.name))),
		assignee: uniq(tasks.flatMap((t) => [...t.details.assignees])),
		column: uniq(tasks.flatMap((t) => (t.kanbanColumn === null ? [] : [t.kanbanColumn.name]))),
		pr: PR_STATES.filter((s) => tasks.some((t) => t.linkedPullRequests.some((pr) => pr.state === s)))
	};
}

export type FilterKind = 'repo' | 'label' | 'assignee' | 'column' | 'pr';
const FIELD: Record<FilterKind, 'repos' | 'labels' | 'assignees' | 'columns' | 'prStates'> = {
	repo: 'repos',
	label: 'labels',
	assignee: 'assignees',
	column: 'columns',
	pr: 'prStates'
};
export const FILTER_LABEL: Record<FilterKind, string> = {
	repo: t('inbox.filters.kind.repo'),
	label: t('inbox.filters.kind.label'),
	assignee: t('inbox.filters.kind.assignee'),
	column: t('inbox.filters.kind.column'),
	pr: t('inbox.filters.kind.pr')
};

/** Activa o desactiva un valor de un filtro. */
export function toggleValue(q: InboxQuery, kind: FilterKind, value: string): InboxQuery {
	const field = FIELD[kind];
	const current = q[field] as readonly string[];
	const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
	return { ...q, [field]: next };
}

export interface Chip {
	readonly id: string;
	readonly label: string;
	readonly value: string;
	readonly remove: (q: InboxQuery) => InboxQuery;
}

/** Un chip por filtro activo, con lo necesario para quitarlo. */
export function chipsOf(q: InboxQuery): Chip[] {
	const chips: Chip[] = [];
	for (const kind of Object.keys(FIELD) as FilterKind[]) {
		const values = q[FIELD[kind]] as readonly string[];
		if (values.length === 0) continue;
		chips.push({
			id: kind,
			label: FILTER_LABEL[kind],
			value: values.map((v) => (kind === 'pr' ? PR_STATE_LABEL[v as PullRequestState] : v)).join(' · '),
			remove: (query) => ({ ...query, [FIELD[kind]]: [] })
		});
	}
	if (q.planned !== null) chips.push({ id: 'planned', label: t('inbox.filters.chip.today'), value: q.planned ? t('inbox.filters.chip.planned') : t('inbox.filters.chip.notPlanned'), remove: (x) => ({ ...x, planned: null }) });
	if (q.unestimated) chips.push({ id: 'unestimated', label: t('inbox.filters.chip.estimate'), value: t('inbox.filters.chip.unestimated'), remove: (x) => ({ ...x, unestimated: false }) });
	if (q.completed) chips.push({ id: 'completed', label: t('inbox.filters.chip.completed'), value: t('inbox.filters.chip.included'), remove: (x) => ({ ...x, completed: false }) });
	return chips;
}

/** Quita todos los filtros y la búsqueda, conservando agrupación y orden. */
export const clearFilters = (q: InboxQuery): InboxQuery => ({ ...EMPTY_QUERY, groupBy: q.groupBy, sort: q.sort });
