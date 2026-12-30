import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LinkPullRequestToTask, ListRecentPullRequests } from '#core/application/tasks/link-pull-request';
import { SqliteSyncScope } from '#infrastructure/settings/sqlite-sync-scope';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { FakeGitHub } from '../../support/fake-github';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { aTask, GITHUB_IN_PROJECT, unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let list: ListRecentPullRequests;
let link: LinkPullRequestToTask;

const pr = (id: string, number: number, body: string) => ({
	id,
	number,
	title: `Cambio ${number}`,
	repository: 'acme/web',
	state: 'OPEN' as const,
	updatedAt: '2026-12-09T10:00:00Z',
	body
});

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.myPullRequests.push(pr('PR_9', 9, 'Arregla el login.'), pr('PR_8', 8, ''));
	const keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	unwrap(await app.tasks.create(aTask({ id: 'gh', github: GITHUB_IN_PROJECT })));
	unwrap(await app.tasks.create(aTask({ id: 'local' })));
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	list = new ListRecentPullRequests(adapter, new SqliteSyncScope(app.db, app.clock));
	link = new LinkPullRequestToTask(app.tasks, adapter);
});
afterEach(() => github.stop());

describe('Linking a recent PR to the task issue', () => {
	it('lists your recent PRs from any repository', async () => {
		expect(unwrap(await list.execute()).map((p) => `${p.repository}#${p.number} ${p.state}`)).toEqual(['acme/web#9 open', 'acme/web#8 open']);
	});

	it('says which ones already close an issue', async () => {
		github.myPullRequests.push(pr('PR_7', 7, 'Fixes acme/api#12'));
		expect(unwrap(await list.execute()).map((p) => [p.number, p.closesAnIssue])).toEqual([[9, false], [8, false], [7, true]]);
	});

	it('adds "Closes owner/repo#n" to the PR description, which is what links it under Development', async () => {
		unwrap(await link.execute('gh', 'PR_9'));
		expect(github.myPullRequests[0]!.body).toBe('Arregla el login.\n\nCloses acme/web#42');
		unwrap(await link.execute('gh', 'PR_8'));
		expect(github.myPullRequests[1]!.body).toBe('Closes acme/web#42');
	});

	it('linking it again does not repeat the line, not even if it already said so with another keyword', async () => {
		github.myPullRequests[1]!.body = 'Fixes acme/web#42';
		unwrap(await link.execute('gh', 'PR_8'));
		unwrap(await link.execute('gh', 'PR_9'));
		unwrap(await link.execute('gh', 'PR_9'));
		expect(github.myPullRequests.map((p) => p.body)).toEqual(['Arregla el login.\n\nCloses acme/web#42', 'Fixes acme/web#42']);
	});

	it('a local task has no issue to link to', async () => {
		expect(unwrapErr(await link.execute('local', 'PR_9')).kind).toBe('TaskNotLinkedToIssueError');
	});

	it('a PR that does not exist is a GitHub error', async () => {
		expect(unwrapErr(await link.execute('gh', 'PR_nope')).kind).toBe('GitHubApiError');
	});
});
