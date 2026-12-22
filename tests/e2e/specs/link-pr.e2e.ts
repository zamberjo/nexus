import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

const issue: FakeProjectItem = {
	id: 'PVTI_42',
	content: { type: 'Issue', id: 'I_42', number: 42, title: 'Exportar informes', repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { PVTSSF_status: 'opt_todo' }
};

/**
 * Link a recent PR (from any repo) to a task's issue from its detail: GitHub
 * links it under «Development» and it appears on the task.
 */
describe('Linking a recent PR', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_link', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		github.myPullRequests.push(
			{ id: 'PR_9', number: 9, title: 'Exporta a CSV', repository: 'acme/web', state: 'OPEN', updatedAt: '2026-12-09T10:00:00Z', body: 'Primer paso.' },
			{ id: 'PR_3', number: 3, title: 'Refactor viejo', repository: 'acme/api', state: 'MERGED', updatedAt: '2026-11-01T10:00:00Z', body: '' },
			{ id: 'PR_2', number: 2, title: 'Login con SSO', repository: 'acme/web', state: 'OPEN', updatedAt: '2026-10-01T10:00:00Z', body: 'Closes acme/web#77' }
		);
		await appReady();
		await connectGitHub('ghp_e2e_link');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-title').click();
		await expect(byTestId('detail-title')).toHaveText('Exportar informes');
	});

	it('«Vincular PR» lists your recent PRs that close no issue yet, from any repository', async () => {
		await expect(allByTestId('detail-pr')).toBeElementsArrayOfSize(0);
		await byTestId('detail-link-pr').click();
		await expect(allByTestId('recent-pr')).toBeElementsArrayOfSize(2);
		expect(await textsOf('recent-pr-title')).toEqual(['Exporta a CSV', 'Refactor viejo']);
	});

	it('«Mostrar todos» adds the ones already linked to another issue, marked as such', async () => {
		await expect(byTestId('recent-prs-all')).toHaveText('Mostrar todos (3)');
		await byTestId('recent-prs-all').click();
		expect(await textsOf('recent-pr-title')).toEqual(['Exporta a CSV', 'Refactor viejo', 'Login con SSO']);
		await expect(allByTestId('recent-pr-linked')).toBeElementsArrayOfSize(1);
		await expect(byTestId('recent-prs-all')).not.toBeExisting();
	});

	it('choosing one links it on GitHub and it appears on the task', async () => {
		await browser.$('[data-testid="recent-pr"][data-pr-id="PR_9"]').click();
		await expect(byTestId('recent-prs')).not.toBeExisting();
		await browser.waitUntil(async () => fakeGitHub().myPullRequests[0]!.body === 'Primer paso.\n\nCloses acme/api#42', {
			timeoutMsg: 'the PR description never got the closing keyword'
		});
		await expect(byTestId('detail-pr')).toBeDisplayed({ wait: 15_000 });
		await expect(byTestId('detail-pr')).toHaveText(expect.stringContaining('#9'));
	});

	it('the one already linked is not offered again', async () => {
		await byTestId('detail-link-pr').click();
		// Reopening the list goes back to the unlinked ones.
		await expect(allByTestId('recent-pr')).toBeElementsArrayOfSize(1);
		expect(await textsOf('recent-pr-title')).toEqual(['Refactor viejo']);
	});
});
