import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

function issue(number: number): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title: `Issue ${number}`, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: 'opt_todo' }
	};
}

/**
 * Syncing a large Project when GitHub cuts heavy queries short with an empty
 * 200, and a column created on GitHub after configuring the Project showing up
 * with its tasks.
 */
describe('Syncing a large Project with changing columns', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_resilience', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		for (let n = 1; n <= 30; n++) github.addItem('PVT_sprint', issue(n));
		// Like GitHub with a heavy Project: pages over 30 items come back empty.
		github.emptyResponseAbovePageSize = 30;
		await appReady();
		await connectGitHub('ghp_e2e_resilience');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
	});

	it('downloads every issue even when GitHub cuts large pages', async () => {
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('30 nuevas'), { wait: 20_000 });
		const sizes = fakeGitHub()
			.requests.filter((r) => r.operation === 'ProjectItems')
			.map((r) => (r.variables as { first: number }).first);
		// 100 and 50 fail three times each (Rust retries), then it drops to 25.
		expect(sizes).toEqual([100, 100, 100, 50, 50, 50, 25, 25]);
	});

	it('a Status option created on GitHub shows up as a column with the task moved to it', async () => {
		const github = fakeGitHub();
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', [
			{ id: 'opt_todo', name: 'Todo' },
			{ id: 'opt_doing', name: 'In Progress' },
			{ id: 'opt_review', name: 'In Review' },
			{ id: 'opt_done', name: 'Done' }
		]);
		github.updateItem('PVTI_7', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_review' } }));
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 actualizadas'), { wait: 20_000 });

		await byTestId('nav-project').click();
		// Done isn't synced (default filter) and is hidden; the new column does show.
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(3);
		expect(await textsOf('kanban-column-name')).toEqual(['Todo', 'In Progress', 'In Review']);
		const review = browser.$('[data-testid="kanban-column"][data-option-id="opt_review"]');
		const titles = await review.$$('[data-testid="kanban-card-title"]').map(async (t) => String(await t.getProperty('textContent')).trim());
		expect(titles).toEqual(['Issue 7']);
	});
});
