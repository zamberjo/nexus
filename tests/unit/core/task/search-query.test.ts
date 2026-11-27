import { describe, expect, it } from 'vitest';
import { SearchQuery } from '#core/domain/task/search-query';
import { aTask, GITHUB_IN_PROJECT, unwrap, unwrapErr } from '../../../support/fixtures';

const login = aTask({
	id: 'login',
	title: 'Configuración del login',
	github: GITHUB_IN_PROJECT,
	kanbanColumn: { optionId: 'o-wip', name: 'In Progress' },
	linkedPullRequests: [
		{ repository: 'acme/web', number: 51, nodeId: 'PR_51', title: 'Login', url: 'https://github.com/acme/web/pull/51', state: 'open', remoteUpdatedAt: 1, branch: null, checks: null }
	]
});
const api = aTask({
	id: 'api',
	title: 'API rate limit',
	github: { repository: 'acme/api', issueNumber: 42, issueNodeId: 'I_api42', projectItemId: null, projectConfigId: null }
});
const local = aTask({ id: 'local', title: 'Login page copy', completedAt: Date.parse('2026-11-02T00:00:00Z') });
const all = [login, api, local];

const search = (q: string) => unwrap(SearchQuery.parse(q)).toSpecification().filter(all).map((t) => t.id.value);

describe('SearchQuery: búsqueda instantánea por #id, PR, repo, estado y texto', () => {
	it('#id busca la issue en cualquier repositorio; owner/repo#id en uno concreto', () => {
		expect(search('#42')).toEqual(['login', 'api']);
		expect(search('acme/api#42')).toEqual(['api']);
	});

	it('pr:N / pr#N encuentra la tarea a la que está vinculado el PR', () => {
		expect(search('pr:51')).toEqual(['login']);
		expect(search('PR#51')).toEqual(['login']);
	});

	it('texto libre: todas las palabras, sin distinguir mayúsculas ni tildes', () => {
		expect(search('login')).toEqual(['login', 'local']);
		expect(search('CONFIGURACION login')).toEqual(['login']);
	});

	it('filtros combinables: repo:, status:"…", is:open|done', () => {
		expect(search('repo:acme/web')).toEqual(['login']);
		expect(search('status:"in progress"')).toEqual(['login']);
		expect(search('login is:done')).toEqual(['local']);
		expect(search('login is:open')).toEqual(['login']);
	});

	it('una consulta vacía lo devuelve todo; un repo mal formado es un error de validación', () => {
		expect(unwrap(SearchQuery.parse('   ')).isEmpty).toBe(true);
		expect(search('')).toEqual(['login', 'api', 'local']);
		expect(unwrapErr(SearchQuery.parse('repo:nope')).kind).toBe('ValidationError');
	});
});
