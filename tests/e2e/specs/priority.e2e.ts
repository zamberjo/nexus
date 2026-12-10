import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

const board: FakeProject = {
	id: 'PVT_prio',
	number: 4,
	title: 'Delivery',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{ id: 'F_status', name: 'Status', dataType: 'SINGLE_SELECT', options: [{ id: 'todo', name: 'Todo' }, { id: 'done', name: 'Done' }] },
		{ id: 'F_prio', name: 'Priority', dataType: 'SINGLE_SELECT', options: [{ id: 'p0', name: 'P0' }, { id: 'p1', name: 'P1' }, { id: 'p2', name: 'P2' }] }
	]
};

const issue = (n: number, title: string, prio: string): FakeProjectItem => ({
	id: `PVTI_${n}`,
	content: { type: 'Issue', id: `I_${n}`, number: n, title, repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { F_status: 'todo', F_prio: prio }
});

/**
 * Prioridades P0/P1/P2 del campo Priority del Project: se detectan solas, se
 * ven con sus nombres, ordenan (P0 la más prioritaria) y cambiarlas en Nexus
 * llega a GitHub.
 */
describe('Prioridades de las issues', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_prio', { login: 'octo-nexus', name: null });
		github.addProject(board);
		github.addItem('PVT_prio', issue(1, 'Menor', 'p2'));
		github.addItem('PVT_prio', issue(2, 'Urgente', 'p0'));
		await appReady();
		await connectGitHub('ghp_e2e_prio');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_prio');
		await expect(byTestId('field-status')).toHaveValue('F_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
	});

	it('Ajustes enseña el campo de prioridad detectado y sus opciones en orden', async () => {
		await expect(byTestId('wf-priority-field')).toHaveValue('F_prio');
		expect(await textsOf('wf-priority-option')).toEqual(['P0', 'P1', 'P2']);
	});

	it('la Bandeja en tabla enseña P0/P2 y ordena con P0 primero', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await byTestId('layout-table').click();
		await byTestId('sort-priority').click();
		await browser.waitUntil(async () => (await textsOf('table-priority')).length === 2);
		const first = await textsOf('table-priority');
		// Un clic ordena por prioridad; si quedó de menor a mayor, otro lo invierte.
		if (first[0] !== 'P0') await byTestId('sort-priority').click();
		await browser.waitUntil(async () => JSON.stringify(await textsOf('table-priority')) === '["P0","P2"]', { timeoutMsg: 'P0 never came first' });
		expect(await textsOf('table-title')).toEqual(['Urgente', 'Menor']);
	});

	it('en el detalle se elige entre P0, P1 y P2, y el cambio llega a GitHub', async () => {
		await (await allByTestId('table-title'))[1]!.click();
		await expect(byTestId('detail-title')).toHaveText('Menor');
		// Primero salen los niveles de Nexus y, al cargar el Project, sus opciones: se espera a las de GitHub.
		const optionTexts = () =>
			browser.execute(() => [...document.querySelectorAll('[data-testid="detail-priority"] option')].map((o) => o.textContent?.trim() ?? ''));
		await browser.waitUntil(async () => JSON.stringify(await optionTexts()) === '["Sin prioridad","P0","P1","P2"]', {
			timeoutMsg: 'the priority selector never offered P0, P1 and P2'
		});
		await expect(byTestId('detail-priority')).toHaveValue('medium');
		await byTestId('detail-priority').selectByVisibleText('P1');
		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', 'F_prio') === 'p1', { timeoutMsg: 'GitHub never got P1' });
	});
});
