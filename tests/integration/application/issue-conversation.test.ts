import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GetIssueConversation } from '#core/application/tasks/issue-conversation';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { FakeGitHub } from '../../support/fake-github';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { aTask, GITHUB_IN_PROJECT, unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let app: ReturnType<typeof testApp>;
let conversation: GetIssueConversation;

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: null });
	github.addProject({ id: 'PVT_1', number: 1, title: 'P', owner: { login: 'acme', type: 'Organization' }, fields: [] });
	github.addItem('PVT_1', {
		id: 'PVTI_42',
		content: {
			type: 'Issue',
			id: 'I_kwDOA42',
			number: 42,
			title: 'Login',
			repository: 'acme/web',
			bodyHtml: '<p>Hola</p>',
			thread: [{ author: 'marta-r', createdAt: '2026-12-01T10:00:00Z', bodyHtml: '<p>Vale</p>' }]
		}
	});
	const keychain = new InMemoryKeychain();
	keychain.token = 'ghp_valid';
	app = testApp();
	unwrap(await app.tasks.create(aTask({ id: 'gh', github: GITHUB_IN_PROJECT })));
	unwrap(await app.tasks.create(aTask({ id: 'local' })));
	conversation = new GetIssueConversation(app.tasks, new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain)));
});
afterEach(() => github.stop());

describe('Description and comments of an issue', () => {
	it('are requested from GitHub by the id of the task issue', async () => {
		const result = unwrap(await conversation.execute('gh'));
		expect(result?.description.bodyHtml).toBe('<p>Hola</p>');
		expect(result?.comments.map((c) => [c.author, c.bodyHtml, c.createdAtEpochMs])).toEqual([['marta-r', '<p>Vale</p>', Date.parse('2026-12-01T10:00:00Z')]]);
		expect(result?.totalComments).toBe(1);
		expect(github.requests.at(-1)).toMatchObject({ operation: 'IssueConversation', variables: { id: 'I_kwDOA42' } });
	});

	it('a local task has none, and GitHub is not asked', async () => {
		expect(unwrap(await conversation.execute('local'))).toBeNull();
		expect(github.requests).toHaveLength(0);
	});

	it('a task that does not exist is NotFoundError', async () => {
		expect(unwrapErr(await conversation.execute('nope')).kind).toBe('NotFoundError');
	});
});
