import { describe, expect, it } from 'vitest';
import {
	applyQuery,
	chipsOf,
	clearFilters,
	EMPTY_QUERY,
	filterOptions,
	groupTasks,
	parseQuery,
	serializeQuery,
	sortTasks,
	toggleValue,
	type InboxQuery
} from '../../../src/ui/inbox-query';
import { aTask, GITHUB_IN_PROJECT } from '../../support/fixtures';

const pr = (state: string, number = 7) => ({
	repository: 'acme/web',
	number,
	nodeId: `PR_${number}`,
	title: 'PR',
	url: `https://github.com/acme/web/pull/${number}`,
	state,
	remoteUpdatedAt: 1,
	branch: null,
	checks: null
});
const gh = (repository: string, issueNumber: number) => ({ ...GITHUB_IN_PROJECT, repository, issueNumber, issueNodeId: `I_${repository}${issueNumber}`, projectItemId: `PVTI_${repository}${issueNumber}` });

const login = aTask({
	id: 'login',
	title: 'Arreglar login con SSO',
	github: gh('acme/api', 412),
	kanbanColumn: { optionId: 'doing', name: 'In Progress' },
	priority: 'high',
	estimateMinutes: 180,
	linkedPullRequests: [pr('in_review', 431)],
	details: { labels: [{ name: 'bug', color: 'd73a4a' }, { name: 'auth', color: '0e8a16' }], assignees: ['marta-r'], commentCount: 4, fields: [] }
});
const csv = aTask({
	id: 'csv',
	title: 'Timeout en la exportación CSV',
	github: gh('acme/api', 415),
	kanbanColumn: { optionId: 'todo', name: 'Todo' },
	priority: 'urgent',
	estimateMinutes: 120,
	details: { labels: [{ name: 'bug', color: 'd73a4a' }], assignees: ['jl'], commentCount: 0, fields: [] }
});
const vite = aTask({
	id: 'vite',
	title: 'Actualizar dependencias de Vite',
	github: gh('acme/web', 1195),
	kanbanColumn: { optionId: 'done', name: 'Done' },
	linkedPullRequests: [pr('merged', 1210)],
	completedAt: Date.parse('2026-11-02T09:00:00Z'),
	updatedAt: Date.parse('2026-11-02T09:00:00Z')
});
const demo = aTask({ id: 'demo', title: 'Preparar demo del viernes', dueDate: '2026-11-27' });
const all = [login, csv, vite, demo];
const ctx = { plannedToday: new Set(['login', 'demo']), trackedMinutes: new Map([['login', 125]]) };
const q = (overrides: Partial<InboxQuery>): InboxQuery => ({ ...EMPTY_QUERY, ...overrides });
const ids = (tasks: readonly { id: { value: string } }[]) => tasks.map((t) => t.id.value);

describe('Filtros de la Bandeja', () => {
	it('por defecto solo abiertas; completadas solo si se piden', () => {
		expect(ids(applyQuery(all, EMPTY_QUERY, ctx))).toEqual(['login', 'csv', 'demo']);
		expect(ids(applyQuery(all, q({ completed: true }), ctx))).toEqual(['login', 'csv', 'vite', 'demo']);
	});

	it('combina tipos con AND y valores de un tipo con OR', () => {
		expect(ids(applyQuery(all, q({ labels: ['bug'] }), ctx))).toEqual(['login', 'csv']);
		expect(ids(applyQuery(all, q({ labels: ['bug'], assignees: ['jl'] }), ctx))).toEqual(['csv']);
		expect(ids(applyQuery(all, q({ assignees: ['jl', 'marta-r'] }), ctx))).toEqual(['login', 'csv']);
		expect(ids(applyQuery(all, q({ repos: ['ACME/web'], completed: true }), ctx))).toEqual(['vite']);
		expect(ids(applyQuery(all, q({ prStates: ['in_review'] }), ctx))).toEqual(['login']);
		expect(ids(applyQuery(all, q({ columns: ['Todo'] }), ctx))).toEqual(['csv']);
		expect(ids(applyQuery(all, q({ planned: true }), ctx))).toEqual(['login', 'demo']);
		expect(ids(applyQuery(all, q({ unestimated: true }), ctx))).toEqual(['demo']);
	});

	it('la búsqueda mira título e issue, sin tildes ni mayúsculas', () => {
		expect(ids(applyQuery(all, q({ text: 'exportacion' }), ctx))).toEqual(['csv']);
		expect(ids(applyQuery(all, q({ text: '#412' }), ctx))).toEqual(['login']);
	});

	it('la consulta va y vuelve por la URL sin perder nada', () => {
		const query = q({ text: 'sso', labels: ['bug', 'auth'], prStates: ['in_review'], planned: false, unestimated: true, groupBy: 'repo', sort: { key: 'estimate', dir: 'desc' } });
		expect(parseQuery(serializeQuery(query))).toEqual(query);
		expect(serializeQuery(EMPTY_QUERY)).toBe('');
	});

	it('cada filtro activo es un chip que se puede quitar', () => {
		const query = toggleValue(toggleValue(q({ unestimated: true }), 'repo', 'acme/api'), 'repo', 'acme/web');
		const chips = chipsOf(query);
		expect(chips.map((c) => `${c.label} ${c.value}`)).toEqual(['repo acme/api · acme/web', 'estimación sin estimar']);
		expect(chips[0]!.remove(query).repos).toEqual([]);
		expect(toggleValue(query, 'repo', 'acme/api').repos).toEqual(['acme/web']);
		expect(clearFilters({ ...query, groupBy: 'repo' })).toEqual(q({ groupBy: 'repo' }));
	});

	it('ofrece los valores que aparecen en las tareas', () => {
		expect(filterOptions(all)).toEqual({
			repo: ['acme/api', 'acme/web'],
			label: ['auth', 'bug'],
			assignee: ['jl', 'marta-r'],
			column: ['Done', 'In Progress', 'Todo'],
			pr: ['in_review', 'merged']
		});
	});
});

describe('Agrupar y ordenar', () => {
	it('por columna en el orden de GitHub, con las locales al final', () => {
		const groups = groupTasks(all, 'column', ['Todo', 'In Progress', 'Done']);
		expect(groups.map((g) => [g.label, ids(g.tasks)])).toEqual([
			['Todo', ['csv']],
			['In Progress', ['login']],
			['Done', ['vite']],
			['Tareas locales', ['demo']]
		]);
	});

	it('por prioridad de más a menos y por asignado (una tarea puede estar en varios grupos)', () => {
		expect(groupTasks(all, 'priority', []).map((g) => g.label)).toEqual(['Urgente', 'Alta', 'Sin prioridad']);
		expect(groupTasks(all, 'assignee', []).map((g) => g.label)).toEqual(['@jl', '@marta-r', 'Sin asignar']);
	});

	it('ordena por estimación, tiempo o fecha; lo que no tiene valor va al final', () => {
		expect(ids(sortTasks(all, { key: 'estimate', dir: 'asc' }, ctx, []))).toEqual(['csv', 'login', 'vite', 'demo']);
		expect(ids(sortTasks(all, { key: 'tracked', dir: 'desc' }, ctx, []))).toEqual(['login', 'csv', 'vite', 'demo']);
		expect(ids(sortTasks(all, { key: 'due', dir: 'asc' }, ctx, []))[0]).toBe('demo');
	});
});
