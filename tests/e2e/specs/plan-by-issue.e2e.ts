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

/** Types into «Añadir al plan…» and waits for the suggestions to be `expected` (the search is slightly debounced). */
async function typeInPlan(text: string, expected: string[]): Promise<void> {
	await byTestId('plan-new-title').setValue(text);
	await browser.waitUntil(async () => JSON.stringify(await textsOf('plan-suggestion-title')) === JSON.stringify(expected), {
		timeoutMsg: `suggestions for "${text}" were never ${expected.join(', ')} (${(await textsOf('plan-suggestion-title')).join(', ')})`
	});
}

/** Total tasks on Today (plan + pending), to check nothing gets duplicated. */
const allTasks = async () => (await allByTestId('plan-row')).length + (await allByTestId('task-row')).length;

/**
 * «Añadir al plan…» on Today looks the task up by issue number or title. If it
 * exists it plans it; otherwise it creates a local task and plans that.
 */
describe('Adding to the plan by issue number or title', () => {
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

	it("#773 and Enter plans that issue's task", async () => {
		await typeInPlan('#773', ['Migrar a Postgres']);
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await planTitles()).toEqual(['Migrar a Postgres']);
		await expect(byTestId('plan-new-title')).toHaveValue('');
		expect(await allTasks()).toBe(3);
	});

	it('an issue that is not imported shows a notice and creates nothing', async () => {
		await typeInPlan('acme/api#999', []);
		await expect(byTestId('plan-suggestions-message')).toHaveText(expect.stringContaining('No hay ninguna tarea abierta con la issue acme/api#999'));
		await browser.keys(KEY.enter);
		await expect(byTestId('home-error')).toHaveText(expect.stringContaining('acme/api#999'));
		expect(await allTasks()).toBe(3);
	});

	it('the exact title of an existing task plans it without duplicating it', async () => {
		await typeInPlan('escribir informe', ['Escribir informe', 'Crear tarea «escribir informe»']);
		await expect(browser.$('[data-testid="plan-suggestion"][data-selected="true"]')).toHaveAttribute('data-kind', 'task');
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(2);
		expect(await planTitles()).toEqual(['Migrar a Postgres', 'Escribir informe']);
		expect(await allTasks()).toBe(3);
	});

	it('with a partial match Enter would create another task: ↓ picks the existing one', async () => {
		await typeInPlan('sso', ['Login con SSO', 'Crear tarea «sso»']);
		await expect(browser.$('[data-testid="plan-suggestion"][data-selected="true"]')).toHaveAttribute('data-kind', 'create');
		await browser.keys(KEY.arrowDown);
		await expect(browser.$('[data-testid="plan-suggestion"][data-selected="true"]')).toHaveAttribute('data-kind', 'task');
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(3);
		expect(await planTitles()).toEqual(['Migrar a Postgres', 'Escribir informe', 'Login con SSO']);
	});

	it('a title that does not exist creates a local task and plans it', async () => {
		await typeInPlan('Llamar a proveedores', ['Crear tarea «Llamar a proveedores»']);
		await browser.keys(KEY.enter);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(4);
		expect((await planTitles())[3]).toBe('Llamar a proveedores');
		expect(await allTasks()).toBe(4);
	});
});
