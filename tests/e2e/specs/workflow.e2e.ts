import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { KEY, appReady, blur, byTestId, connectGitHub, expectTextContent, fakeGitHub, clickRowAction, logOnRow } from '../support';

const board: FakeProject = {
	id: 'PVT_flow',
	number: 3,
	title: 'Delivery',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{
			id: 'PVTSSF_status',
			name: 'Status',
			dataType: 'SINGLE_SELECT',
			options: [
				{ id: 'opt_todo', name: 'Todo' },
				{ id: 'opt_doing', name: 'In Progress' },
				{ id: 'opt_techval', name: 'Tech validation' },
				{ id: 'opt_done', name: 'Done' }
			]
		},
		{ id: 'PVTF_estimate', name: 'Estimate', dataType: 'NUMBER' },
		{ id: 'PVTF_spent', name: 'Time Spent', dataType: 'NUMBER' }
	]
};

const issue: FakeProjectItem = {
	id: 'PVTI_7',
	content: { type: 'Issue', id: 'I_7', number: 7, title: 'Exportar informes', repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { PVTSSF_status: 'opt_todo' }
};

const status = () => fakeGitHub().itemValue('PVTI_7', 'PVTSSF_status');
const spent = () => fakeGitHub().itemValue('PVTI_7', 'PVTF_spent');

async function syncFromPalette(): Promise<void> {
	await blur();
	await browser.keys([KEY.ctrl, 'k']);
	await browser.keys('sincronizar');
	await browser.$('[data-testid="palette-command"][data-value="Sincronizar con GitHub"]').click();
}

/**
 * Flujo de trabajo de un Project: iniciar el cronómetro pasa la issue a In
 * Progress, el tiempo se sube al pausar, completar la pasa a la columna
 * elegida (Tech validation) y la sincronización no la reabre salvo que en
 * GitHub la muevan.
 */
describe('Flujo de trabajo de una issue', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_flow', { login: 'octo-nexus', name: null });
		github.addProject(board);
		github.addItem('PVT_flow', issue);
		await appReady();
		await connectGitHub('ghp_e2e_flow');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_flow');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
	});

	it('por defecto, iniciar pasa a In Progress y completar no mueve', async () => {
		await expect(byTestId('wf-on-start')).toHaveValue('opt_doing');
		await expect(byTestId('wf-on-complete')).toHaveValue('');
	});

	it('se elige Tech validation al completar y el redondeo del tiempo, y se recuerda', async () => {
		await byTestId('wf-on-complete').selectByAttribute('value', 'opt_techval');
		await expect(byTestId('workflow-saved')).toBeDisplayed();
		await byTestId('wf-rounding').selectByAttribute('value', '5');
		await byTestId('wf-min-delta').selectByAttribute('value', '0');
		await browser.waitUntil(async () => (await byTestId('wf-min-delta').getValue()) === '0');
		await browser.refresh();
		await expect(byTestId('wf-on-complete')).toHaveValue('opt_techval');
		await expect(byTestId('wf-on-start')).toHaveValue('opt_doing');
		await expect(byTestId('wf-rounding')).toHaveValue('5');
		await expect(byTestId('wf-min-delta')).toHaveValue('0');
	});

	it('iniciar el cronómetro pasa la issue a In Progress en GitHub', async () => {
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Exportar informes');
		await browser.waitUntil(async () => status() === 'opt_doing', { timeout: 15_000, timeoutMsg: 'GitHub never moved the issue to In Progress' });
	});

	it('con el cronómetro en marcha no se sube el tiempo; al pausar, sí', async () => {
		// Imputar es una acción del plan: se planifica antes.
		await clickRowAction('task-plan');
		await logOnRow(await byTestId('plan-row'), 20);
		await browser.pause(3_000);
		expect(spent()).toBeUndefined();
		await byTestId('timer-pause').click();
		// En horas con dos decimales: 20 min (redondeados a 5) son 0,33.
		await browser.waitUntil(async () => spent() === 0.33, { timeout: 15_000, timeoutMsg: 'Time Spent was never 20 minutes after pausing' });
	});

	it('completar pasa la issue a Tech validation, y sincronizar no la reabre', async () => {
		await byTestId('task-title').click();
		// Con la descripción y los comentarios, el botón queda abajo, donde salen los avisos: se centra antes.
		await byTestId('detail-complete').scrollIntoView({ block: 'center' });
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
		await browser.waitUntil(async () => status() === 'opt_techval', { timeout: 15_000, timeoutMsg: 'GitHub never moved the issue to Tech validation' });
		await syncFromPalette();
		await browser.pause(3_000);
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
	});

	it('si en GitHub la devuelven a In Progress, al sincronizar se reabre', async () => {
		fakeGitHub().updateItem('PVTI_7', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_doing' } }));
		await syncFromPalette();
		await expect(byTestId('detail-complete')).toHaveText('Completar', { wait: 15_000 });
		await expectTextContent('detail-column', 'In Progress');
	});
});
