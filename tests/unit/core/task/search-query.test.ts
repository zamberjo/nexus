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

describe('SearchQuery: instant search by #id, PR, repo, status and text', () => {
	it('#id finds the issue in any repository; owner/repo#id in a specific one', () => {
		expect(search('#42')).toEqual(['login', 'api']);
		expect(search('acme/api#42')).toEqual(['api']);
	});

	it('pr:N / pr#N finds the task the PR is linked to', () => {
		expect(search('pr:51')).toEqual(['login']);
		expect(search('PR#51')).toEqual(['login']);
	});

	it('free text: all the words, ignoring case and accents', () => {
		expect(search('login')).toEqual(['login', 'local']);
		expect(search('CONFIGURACION login')).toEqual(['login']);
	});

	it('combinable filters: repo:, status:"…", is:open|done', () => {
		expect(search('repo:acme/web')).toEqual(['login']);
		expect(search('status:"in progress"')).toEqual(['login']);
		expect(search('login is:done')).toEqual(['local']);
		expect(search('login is:open')).toEqual(['login']);
	});

	it('an empty query returns everything; a malformed repo is a validation error', () => {
		expect(unwrap(SearchQuery.parse('   ')).isEmpty).toBe(true);
		expect(search('')).toEqual(['login', 'api', 'local']);
		expect(unwrapErr(SearchQuery.parse('repo:nope')).kind).toBe('ValidationError');
	});
});
