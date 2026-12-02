import { describe, expect, it } from 'vitest';
import { OpenOnGitHub } from '#core/application/tasks/open-on-github';
import { testApp } from '../../support/app';
import { aTask, GITHUB_IN_PROJECT, unwrap, unwrapErr } from '../../support/fixtures';
import { RecordingBrowser } from '../../support/recording-browser';

const PR = {
	repository: 'acme/web',
	number: 7,
	nodeId: 'PR_7',
	title: 'Login form',
	url: 'https://github.com/acme/web/pull/7',
	state: 'in_review' as const,
	remoteUpdatedAt: Date.parse('2026-11-02T10:00:00Z'),
	branch: null,
	checks: null
};

async function setup() {
	const app = testApp();
	const browser = new RecordingBrowser();
	unwrap(await app.tasks.create(aTask({ id: 'gh', github: GITHUB_IN_PROJECT, linkedPullRequests: [PR] })));
	unwrap(await app.tasks.create(aTask({ id: 'local' })));
	return { browser, open: new OpenOnGitHub(app.tasks, browser) };
}

describe('Abrir en GitHub', () => {
	it('abre la issue de la tarea', async () => {
		const { browser, open } = await setup();
		unwrap(await open.execute({ taskId: 'gh', pullRequestNumber: null }));
		expect(browser.opened).toEqual(['https://github.com/acme/web/issues/42']);
	});

	it('o una de sus PRs vinculadas', async () => {
		const { browser, open } = await setup();
		unwrap(await open.execute({ taskId: 'gh', pullRequestNumber: 7 }));
		expect(browser.opened).toEqual(['https://github.com/acme/web/pull/7']);
		expect(unwrapErr(await open.execute({ taskId: 'gh', pullRequestNumber: 8 })).kind).toBe('NotFoundError');
	});

	it('una tarea local no tiene nada que abrir', async () => {
		const { browser, open } = await setup();
		expect(unwrapErr(await open.execute({ taskId: 'local', pullRequestNumber: null })).kind).toBe('TaskNotLinkedToIssueError');
		expect(browser.opened).toEqual([]);
	});
});
