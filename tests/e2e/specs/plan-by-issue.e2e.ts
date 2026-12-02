import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

function issue(number: number, title: string): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: 'opt_todo' }
	};
}

const planTitles = () =>
	browser.$$('[data-testid="plan-row"] [data-testid="task-title"]').map(async (e) => String(await e.getProperty('textContent')).trim());

/** Escribe en «Añadir al plan…» y espera a que las sugerencias sean `expected` (la búsqueda va con un pequeño retardo). */
async function typeInPlan(text: string, expected: string[]): Promise<void> {
	await byTestId('plan-new-title').setValue(text);
	await browser.waitUntil(async () => JSON.stringify(await textsOf('plan-suggestion-title')) === JSON.stringify(expected), {
		timeoutMsg: `suggestions for "${text}" were never ${expected.join(', ')} (${(await textsOf('plan-suggestion-title')).join(', ')})`
	});
}

/** Total de tareas en Hoy (plan + pendientes), para comprobar que no se duplica nada. */
const allTasks = async () => (await allByTestId('plan-row')).length + (await allByTestId('task-row')).length;

/**
 * «Añadir al plan…» en Hoy busca la tarea por número de issue o por título.
 * Si existe la planifica; si no, crea una tarea local y la planifica.
 */
describe('Añadir al plan por número de issue o título', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_plan', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(773, 'Migrar a Postgres'));
		github.addItem('PVT_sprint', issue(12, 'Login con SSO'));
		await appReady();
		await connectGitHub('ghp_e2e_plan');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-new-title').setValue('Escribir informe');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(3);
	});

	it('#773 y Enter planifica la tarea de esa issue', async () => {
		await typeInPlan('#773', ['Migrar a Postgres']);
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await planTitles()).toEqual(['Migrar a Postgres']);
		await expect(byTestId('plan-new-title')).toHaveValue('');
		expect(await allTasks()).toBe(3);
	});

	it('una issue que no está importada avisa y no crea nada', async () => {
		await typeInPlan('acme/api#999', []);
		await expect(byTestId('plan-suggestions-message')).toHaveText(expect.stringContaining('No hay ninguna tarea abierta con la issue acme/api#999'));
		await browser.keys(KEY.enter);
		await expect(byTestId('home-error')).toHaveText(expect.stringContaining('acme/api#999'));
		expect(await allTasks()).toBe(3);
	});

	it('el título exacto de una tarea existente la planifica sin duplicarla', async () => {
		await typeInPlan('escribir informe', ['Escribir informe', 'Crear tarea «escribir informe»']);
		await expect(browser.$('[data-testid="plan-suggestion"][data-selected="true"]')).toHaveAttribute('data-kind', 'task');
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(2);
		expect(await planTitles()).toEqual(['Migrar a Postgres', 'Escribir informe']);
		expect(await allTasks()).toBe(3);
	});

	it('con una coincidencia parcial Enter crearía otra tarea: ↓ elige la existente', async () => {
		await typeInPlan('sso', ['Login con SSO', 'Crear tarea «sso»']);
		await expect(browser.$('[data-testid="plan-suggestion"][data-selected="true"]')).toHaveAttribute('data-kind', 'create');
		await browser.keys(KEY.arrowDown);
		await expect(browser.$('[data-testid="plan-suggestion"][data-selected="true"]')).toHaveAttribute('data-kind', 'task');
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(3);
		expect(await planTitles()).toEqual(['Migrar a Postgres', 'Escribir informe', 'Login con SSO']);
	});

	it('un título que no existe crea una tarea local y la planifica', async () => {
		await typeInPlan('Llamar a proveedores', ['Crear tarea «Llamar a proveedores»']);
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(4);
		expect((await planTitles())[3]).toBe('Llamar a proveedores');
		expect(await allTasks()).toBe(4);
	});
});
