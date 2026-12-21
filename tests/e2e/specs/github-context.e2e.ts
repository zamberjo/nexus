import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, reloadApp, textsOf } from '../support';

function issue(checks: { state: 'SUCCESS' | 'FAILURE' | 'PENDING'; passed: number; total: number }): FakeProjectItem {
	return {
		id: 'PVTI_1',
		content: {
			type: 'Issue',
			id: 'I_1',
			number: 1,
			title: 'Arreglar login con SSO',
			repository: 'acme/api',
			assignees: ['octo-nexus', 'marta-r'],
			labels: [
				{ name: 'bug', color: 'd73a4a' },
				{ name: 'auth', color: '0e8a16' }
			],
			comments: 4,
			pullRequests: [
				{ id: 'PR_31', number: 31, title: 'fix(auth)', repository: 'acme/api', state: 'OPEN', updatedAt: '2026-11-02T10:00:00Z', branch: 'fix/sso-login', checks }
			]
		},
		values: { PVTSSF_status: 'opt_doing' }
	};
}

/**
 * GitHub context on rows and cards: labels with their colour, assignees,
 * comments, the PR branch and the state of its checks, which updates on sync.
 */
describe('GitHub context on rows and cards', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_context', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue({ state: 'PENDING', passed: 2, total: 4 }));
		await appReady();
		await connectGitHub('ghp_e2e_context');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
	});

	it('the Today row shows the PR; in comfortable density, also the state of its checks', async () => {
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-pr')).toEqual(['#31 abierta']);
		// Compact density leaves the checks out (redesign 1.1): they show in comfortable.
		await expect(byTestId('checks')).not.toExist();
		await byTestId('density-comfortable').click();
		await expect(byTestId('checks')).toHaveAttribute('data-state', 'pending');
		await byTestId('density-compact').click();
	});

	it('the Kanban card shows labels, assignees, the PR with checks and comments (no longer the branch)', async () => {
		await byTestId('nav-kanban').click();
		await expect(allByTestId('kanban-card')).toBeElementsArrayOfSize(1);
		expect(await textsOf('label')).toEqual(['bug', 'auth']);
		expect(await allByTestId('avatar').map((a) => a.getAttribute('data-login'))).toEqual(['octo-nexus', 'marta-r']);
		await expect(byTestId('branch')).not.toExist();
		expect(await textsOf('card-pr')).toEqual([expect.stringContaining('#31')]);
		expect((await textsOf('checks'))[0]).toContain('2/4');
		expect(await textsOf('comments')).toEqual(['4']);
	});

	it('when the checks pass on GitHub, the card reflects it on sync', async () => {
		fakeGitHub().updateItem('PVTI_1', () => issue({ state: 'SUCCESS', passed: 4, total: 4 }));
		await reloadApp();
		await browser.waitUntil(async () => (await byTestId('checks').getAttribute('data-state')) === 'success', {
			timeoutMsg: 'the card never showed green checks'
		});
		expect((await textsOf('checks'))[0]).toContain('4/4');
	});
});
