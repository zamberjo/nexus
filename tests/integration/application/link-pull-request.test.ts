import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LinkPullRequestToTask, ListRecentPullRequests } from '#core/application/tasks/link-pull-request';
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
	list = new ListRecentPullRequests(adapter);
	link = new LinkPullRequestToTask(app.tasks, adapter);
});
afterEach(() => github.stop());

describe('Vincular una PR reciente a la issue de la tarea', () => {
	it('lista tus PRs recientes de cualquier repositorio', async () => {
		expect(unwrap(await list.execute()).map((p) => `${p.repository}#${p.number} ${p.state}`)).toEqual(['acme/web#9 open', 'acme/web#8 open']);
	});

	it('añade «Closes owner/repo#n» a la descripción de la PR, que es lo que la enlaza en Development', async () => {
		unwrap(await link.execute('gh', 'PR_9'));
		expect(github.myPullRequests[0]!.body).toBe('Arregla el login.\n\nCloses acme/web#42');
		unwrap(await link.execute('gh', 'PR_8'));
		expect(github.myPullRequests[1]!.body).toBe('Closes acme/web#42');
	});

	it('vincularla otra vez no repite la línea, tampoco si ya lo decía con otra palabra', async () => {
		github.myPullRequests[1]!.body = 'Fixes acme/web#42';
		unwrap(await link.execute('gh', 'PR_8'));
		unwrap(await link.execute('gh', 'PR_9'));
		unwrap(await link.execute('gh', 'PR_9'));
		expect(github.myPullRequests.map((p) => p.body)).toEqual(['Arregla el login.\n\nCloses acme/web#42', 'Fixes acme/web#42']);
	});

	it('una tarea local no tiene issue a la que vincular', async () => {
		expect(unwrapErr(await link.execute('local', 'PR_9')).kind).toBe('TaskNotLinkedToIssueError');
	});

	it('una PR que no existe es un error de GitHub', async () => {
		expect(unwrapErr(await link.execute('gh', 'PR_nope')).kind).toBe('GitHubApiError');
	});
});
