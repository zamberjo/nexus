import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem, FakePullRequest } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, openSettings, clickRowAction } from '../support';

const pr = (number: number, state: FakePullRequest['state']): FakePullRequest => ({
	id: `PR_${number}`,
	number,
	title: `Cambio ${number}`,
	repository: 'acme/api',
	state,
	updatedAt: '2026-11-20T10:00:00Z'
});

const issue: FakeProjectItem = {
	id: 'PVTI_9',
	content: {
		type: 'Issue',
		id: 'I_9',
		number: 9,
		title: 'Refactor del cliente HTTP',
		repository: 'acme/api',
		assignees: ['octo-nexus'],
		pullRequests: [pr(101, 'MERGED'), pr(102, 'MERGED'), pr(103, 'OPEN'), pr(104, 'CLOSED')]
	},
	values: { PVTSSF_status: 'opt_todo', PVTF_estimate: 3 }
};

const cursorOf = async (selector: string) => (await browser.$(selector).getCSSProperty('cursor')).value;

/** Pasa el ratón por encima y espera al tooltip. */
async function hoverTip(selector: string): Promise<string> {
	await browser.$(selector).moveTo();
	await expect(byTestId('tooltip')).toBeDisplayed();
	return String(await byTestId('tooltip').getProperty('textContent')).trim();
}

/**
 * Lo que se ve al pasar el ratón: cursores según lo que se puede hacer,
 * tooltips en enlaces y botones, y filas con muchas PRs que no esconden la
 * estimación.
 */
describe('Cursores, tooltips y filas con muchas PRs', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_affordances', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		await appReady();
		await connectGitHub('ghp_e2e_affordances');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await clickRowAction('task-plan');
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
	});

	it('con cuatro PRs, la fila del plan enseña la principal y «+3», y la estimación sigue a la vista', async () => {
		const row = byTestId('plan-row');
		await expect(row.$$('[data-testid="task-pr"]')).toBeElementsArrayOfSize(1);
		await expect(row.$('[data-testid="task-pr"]')).toHaveText(expect.stringContaining('#103'));
		await expect(row.$('[data-testid="task-pr-more"]')).toHaveText('+3');
		const estimate = row.$('[data-testid="task-estimate"]');
		await expect(estimate).toHaveText('3h');
		await expect(estimate).toBeDisplayedInViewport();
		const rowBox = await row.getSize();
		const rowAt = await row.getLocation();
		const estimateAt = await estimate.getLocation();
		expect(estimateAt.x).toBeLessThan(rowAt.x + rowBox.width);
	});

	it('el tooltip de «+3» lista las demás PRs', async () => {
		const tip = await hoverTip('[data-testid="plan-row"] [data-testid="task-pr-more"]');
		expect(tip.split('\n')).toEqual(['#101 fusionada · Cambio 101', '#102 fusionada · Cambio 102', '#104 cerrada · Cambio 104']);
	});

	it('enlaces y botones llevan tooltip: el título de una tarea, la barra lateral y los botones de solo icono', async () => {
		expect(await hoverTip('[data-testid="plan-row"] [data-testid="task-title"]')).toBe('Refactor del cliente HTTP · abrir el detalle');
		expect(await hoverTip('[data-testid="nav-home"]')).toBe('Hoy (Alt 1)');
		await byTestId('plan-row').moveTo();
		expect(await hoverTip('[data-testid="plan-remove"]')).toBe('Quitar del plan de este día; la tarea sigue en Pendientes (P)');
		expect(await hoverTip('[data-testid="plan-row"] [data-testid="task-pr"]')).toContain('PR #103');
		// Al salir del elemento, se va.
		await byTestId('day-title').moveTo();
		await expect(byTestId('tooltip')).not.toBeExisting();
	});

	it('también sale al llegar con el teclado (Tab)', async () => {
		await byTestId('task-new-title').click();
		await browser.keys(KEY.tab);
		await expect(byTestId('tooltip')).toBeDisplayed();
	});

	it('cada cosa con su cursor: pulsar, escribir, arrastrar, informar y deshabilitado', async () => {
		expect(await cursorOf('[data-testid="plan-row"] [data-testid="task-title"]')).toBe('pointer');
		expect(await cursorOf('[data-testid="nav-home"]')).toBe('pointer');
		expect(await cursorOf('[data-testid="plan-row"] [data-testid="task-timer-start"]')).toBe('pointer');
		expect(await cursorOf('[data-testid="plan-row"] [data-testid="task-estimate"]')).toBe('pointer');
		expect(await cursorOf('[data-testid="task-new-title"]')).toBe('text');
		expect(await cursorOf('[data-testid="plan-row"]')).toBe('grab');
		expect(await cursorOf('[data-testid="plan-row"] [data-testid="task-pr-more"]')).toBe('help');
		await openSettings('datos');
		await byTestId('reset-open').scrollIntoView();
		await byTestId('reset-open').click();
		expect(await cursorOf('[data-testid="reset-confirm"]')).toBe('not-allowed');
		await byTestId('reset-cancel').click();
		await openSettings('preferencias');
		expect(await cursorOf('[data-testid="pref-stop-on-close"]')).toBe('pointer');
	});
});
