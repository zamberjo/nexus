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
 * Contexto de GitHub en filas y tarjetas: labels con su color, personas
 * asignadas, comentarios, rama de la PR y estado de sus checks, que se
 * actualiza al sincronizar.
 */
describe('Contexto de GitHub en filas y tarjetas', () => {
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

	it('la fila de Hoy enseña la PR; en cómoda, también el estado de sus checks', async () => {
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-pr')).toEqual(['#31 abierta']);
		// La compacta deja los checks fuera (rediseño 1.1): salen en la cómoda.
		await expect(byTestId('checks')).not.toExist();
		await byTestId('density-comfortable').click();
		await expect(byTestId('checks')).toHaveAttribute('data-state', 'pending');
		await byTestId('density-compact').click();
	});

	it('la tarjeta del Kanban enseña labels, asignados, PR con checks y comentarios (la rama ya no)', async () => {
		await byTestId('nav-kanban').click();
		await expect(allByTestId('kanban-card')).toBeElementsArrayOfSize(1);
		expect(await textsOf('label')).toEqual(['bug', 'auth']);
		expect(await allByTestId('avatar').map((a) => a.getAttribute('data-login'))).toEqual(['octo-nexus', 'marta-r']);
		await expect(byTestId('branch')).not.toExist();
		expect(await textsOf('card-pr')).toEqual([expect.stringContaining('#31')]);
		expect((await textsOf('checks'))[0]).toContain('2/4');
		expect(await textsOf('comments')).toEqual(['4']);
	});

	it('cuando los checks pasan en GitHub, la tarjeta lo refleja al sincronizar', async () => {
		fakeGitHub().updateItem('PVTI_1', () => issue({ state: 'SUCCESS', passed: 4, total: 4 }));
		await reloadApp();
		await browser.waitUntil(async () => (await byTestId('checks').getAttribute('data-state')) === 'success', {
			timeoutMsg: 'the card never showed green checks'
		});
		expect((await textsOf('checks'))[0]).toContain('4/4');
	});
});
