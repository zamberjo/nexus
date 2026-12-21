import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, openedInBrowser } from '../support';

const issue: FakeProjectItem = {
	id: 'PVTI_773',
	content: {
		type: 'Issue',
		id: 'I_773',
		number: 773,
		title: 'Migrar a Postgres',
		repository: 'acme/api',
		assignees: ['octo-nexus'],
		pullRequests: [
			{ id: 'PR_80', number: 80, title: 'Migración', repository: 'acme/api', state: 'OPEN', isDraft: false, reviewDecision: null, updatedAt: '2026-11-20T10:00:00Z' }
		]
	},
	values: { PVTSSF_status: 'opt_todo' }
};

async function expectOpened(urls: string[]): Promise<void> {
	await browser.waitUntil(async () => JSON.stringify(openedInBrowser()) === JSON.stringify(urls), {
		timeoutMsg: `the browser should have opened ${urls.join(', ')} (opened: ${openedInBrowser().join(', ')})`
	});
}

/**
 * Open a task's issue (or a PR) in the system browser: from the detail, with
 * the o key, from the palette and with the PR badge.
 */
describe('Open on GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_open', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		await appReady();
		await connectGitHub('ghp_e2e_open');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-new-title').setValue('Tarea local');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
	});

	it('the detail button opens the issue in the browser', async () => {
		await (await allByTestId('task-row'))[0]!.$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-issue')).toHaveText('acme/api#773');
		await byTestId('detail-open-github').click();
		await expectOpened(['https://github.com/acme/api/issues/773']);
	});

	it('the PR badge opens the PR', async () => {
		await byTestId('detail-pr').click();
		await expectOpened(['https://github.com/acme/api/issues/773', 'https://github.com/acme/api/pull/80']);
		await byTestId('drawer-close').click();
	});

	it("on Today, o opens the selected task's issue", async () => {
		await blur();
		await browser.keys('j');
		await browser.keys('o');
		await expectOpened(['https://github.com/acme/api/issues/773', 'https://github.com/acme/api/pull/80', 'https://github.com/acme/api/issues/773']);
	});

	it('a local task has nothing to open: it is not offered and o shows a notice', async () => {
		await browser.keys('j');
		await expect((await allByTestId('task-row'))[1]!).toHaveAttribute('data-selected', 'true');
		await browser.keys('o');
		await expect(byTestId('home-error')).toHaveText(expect.stringContaining('tarea local'));
		await (await allByTestId('task-row'))[1]!.$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-issue')).toHaveText('tarea local');
		await expect(byTestId('detail-open-github')).not.toBeExisting();
		await byTestId('drawer-close').click();
		expect(openedInBrowser()).toHaveLength(3);
	});

	it('the palette offers «Abrir en GitHub»', async () => {
		await blur();
		await browser.keys([KEY.ctrl, 'k']);
		await browser.keys('postgres');
		await browser.$('[data-testid="palette-action"][data-value="Abrir en GitHub"]').click();
		await expectOpened([
			'https://github.com/acme/api/issues/773',
			'https://github.com/acme/api/pull/80',
			'https://github.com/acme/api/issues/773',
			'https://github.com/acme/api/issues/773'
		]);
	});

	it('in full screen, o also opens the issue', async () => {
		await (await allByTestId('task-row'))[0]!.$('[data-testid="task-title"]').click();
		await byTestId('drawer-expand').click();
		await browser.waitUntil(async () => new URL(await browser.getUrl()).pathname.startsWith('/tasks/'));
		await expect(byTestId('detail-title')).toHaveText('Migrar a Postgres');
		await blur();
		await browser.keys('o');
		await browser.waitUntil(async () => openedInBrowser().length === 5, { timeoutMsg: 'o did not open the issue from the full-screen detail' });
		expect(openedInBrowser()[4]).toBe('https://github.com/acme/api/issues/773');
	});
});
