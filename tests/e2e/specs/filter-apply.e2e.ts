import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

function issue(number: number, title: string, status: string): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: status }
	};
}

/**
 * Changing a Project's import filter applies at once: the tasks in a column
 * that becomes excluded disappear without waiting for a sync (GitHub does not
 * answer here, so it can only be local).
 */
describe('Applying the import filter at once', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_filter', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'En Todo', 'opt_todo'));
		github.addItem('PVT_sprint', issue(2, 'En curso', 'opt_doing'));
		await appReady();
		await connectGitHub('ghp_e2e_filter');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
	});

	it('excluding Todo removes its tasks from Today even if GitHub does not answer', async () => {
		// From here on GitHub rate-limits requests: the sync that follows the change fails.
		fakeGitHub().rateLimitResetEpochSeconds = Math.floor(Date.now() / 1000) + 3600;
		await byTestId('filter-edit').click();
		await browser.$('[data-testid="filter-exclude"][value="opt_todo"]').click();
		await byTestId('filter-save').click();
		await expect(byTestId('project-filter')).toHaveText('Importa las asignadas a mí, salvo en Todo, Done');

		await byTestId('nav-home').click();
		await appReady();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-title')).toEqual(['En curso']);
	});
});
