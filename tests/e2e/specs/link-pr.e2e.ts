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
 * Vincular una PR reciente (de cualquier repo) a la issue de una tarea desde
 * su detalle: GitHub la enlaza en «Development» y aparece en la tarea.
 */
describe('Vincular una PR reciente', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_link', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		github.myPullRequests.push(
			{ id: 'PR_9', number: 9, title: 'Exporta a CSV', repository: 'acme/web', state: 'OPEN', updatedAt: '2026-12-09T10:00:00Z', body: 'Primer paso.' },
			{ id: 'PR_3', number: 3, title: 'Refactor viejo', repository: 'acme/api', state: 'MERGED', updatedAt: '2026-11-01T10:00:00Z', body: '' }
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

	it('«Vincular PR» enseña tus PRs recientes de cualquier repositorio', async () => {
		await expect(allByTestId('detail-pr')).toBeElementsArrayOfSize(0);
		await byTestId('detail-link-pr').click();
		await expect(allByTestId('recent-pr')).toBeElementsArrayOfSize(2);
		expect(await textsOf('recent-pr-title')).toEqual(['Exporta a CSV', 'Refactor viejo']);
	});

	it('elegir una la enlaza en GitHub y aparece en la tarea', async () => {
		await browser.$('[data-testid="recent-pr"][data-pr-id="PR_9"]').click();
		await expect(byTestId('recent-prs')).not.toBeExisting();
		await browser.waitUntil(async () => fakeGitHub().myPullRequests[0]!.body === 'Primer paso.\n\nCloses acme/api#42', {
			timeoutMsg: 'the PR description never got the closing keyword'
		});
		await expect(byTestId('detail-pr')).toBeDisplayed({ wait: 15_000 });
		await expect(byTestId('detail-pr')).toHaveText(expect.stringContaining('#9'));
	});

	it('la ya vinculada no se vuelve a ofrecer', async () => {
		await byTestId('detail-link-pr').click();
		await expect(allByTestId('recent-pr')).toBeElementsArrayOfSize(1);
		expect(await textsOf('recent-pr-title')).toEqual(['Refactor viejo']);
	});
});
