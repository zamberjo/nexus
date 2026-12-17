import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { appReady, byTestId, connectGitHub, fakeGitHub, openSettings } from '../support';

const board: FakeProject = {
	id: 'PVT_order',
	number: 5,
	title: 'Orden',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{ id: 'F_status', name: 'Status', dataType: 'SINGLE_SELECT', options: [{ id: 'todo', name: 'Todo' }, { id: 'doing', name: 'In Progress' }] },
		{ id: 'F_prio', name: 'Priority', dataType: 'SINGLE_SELECT', options: [{ id: 'p0', name: 'P0' }, { id: 'p1', name: 'P1' }, { id: 'p2', name: 'P2' }] }
	]
};

const item = (n: number, prio: string | null): FakeProjectItem => ({
	id: `PVTI_${n}`,
	content: { type: 'Issue', id: `I_${n}`, number: n, title: `Issue ${n}`, repository: 'acme/api', assignees: ['octo-nexus'] },
	values: prio === null ? { F_status: 'todo' } : { F_status: 'todo', F_prio: prio }
});

/** Títulos de la columna Todo, de arriba abajo (en una sola lectura del DOM). */
const todoTitles = () =>
	browser.execute(() => {
		const column = [...document.querySelectorAll('[data-testid="kanban-column"]')].find(
			(c) => c.querySelector('[data-testid="kanban-column-name"]')?.textContent?.trim() === 'Todo'
		);
		return [...(column?.querySelectorAll('[data-testid="kanban-card-title"]') ?? [])].map((t) => t.textContent?.trim() ?? '');
	});

async function syncFromSettings() {
	await openSettings('projects');
	await byTestId('project-sync').click();
	await expect(byTestId('project-sync-result')).toBeDisplayed();
}

/**
 * Las tarjetas del Kanban salen en el orden del tablero de GitHub: por
 * prioridad (P0 arriba) y, a igual prioridad, en la posición que tienen allí.
 */
describe('Orden del Kanban como en GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_order', { login: 'octo-nexus', name: null });
		github.addProject(board);
		// Orden manual en GitHub: 4, 2, 3, 1, 5.
		github.addItem('PVT_order', item(4, 'p2'));
		github.addItem('PVT_order', item(2, 'p1'));
		github.addItem('PVT_order', item(3, 'p2'));
		github.addItem('PVT_order', item(1, 'p0'));
		github.addItem('PVT_order', item(5, null));
		await appReady();
		await connectGitHub('ghp_e2e_order');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_order');
		await expect(byTestId('field-status')).toHaveValue('F_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('5 nuevas'));
	});

	it('P0 arriba, luego P1, P2 en su orden de GitHub y lo que no tiene prioridad al final', async () => {
		await byTestId('nav-kanban').click();
		await browser.waitUntil(async () => (await todoTitles()).length === 5, { timeoutMsg: 'the Todo column never filled' });
		expect(await todoTitles()).toEqual(['Issue 1', 'Issue 2', 'Issue 4', 'Issue 3', 'Issue 5']);
	});

	it('si en GitHub se reordenan, tras sincronizar el Kanban sigue el orden nuevo', async () => {
		fakeGitHub().moveItem('PVT_order', 'PVTI_3', 0);
		await syncFromSettings();
		await byTestId('nav-kanban').click();
		await browser.waitUntil(async () => JSON.stringify(await todoTitles()) === JSON.stringify(['Issue 1', 'Issue 2', 'Issue 3', 'Issue 4', 'Issue 5']), {
			timeoutMsg: 'the Kanban did not follow the new GitHub order'
		});
	});
});
