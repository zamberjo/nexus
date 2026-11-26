import { $$, expect } from '@wdio/globals';
import { sprintBoard } from '../../support/fake-projects';
import { byTestId, fakeGitHub } from '../support';

const setItemNumberRequests = () => fakeGitHub().requests.filter((r) => r.operation === 'SetItemNumber');

/**
 * Subir el tiempo imputado de punta a punta: imputar desde la pantalla
 * principal → SQLite → "Sincronizar" en Ajustes → Rust → GitHub falso, que
 * acaba con base + tiempo de Nexus en Time Spent.
 */
describe('Subir el tiempo imputado a GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_time', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', {
			id: 'PVTI_1',
			content: { type: 'Issue', id: 'I_1', number: 1, title: 'Arreglar login', repository: 'acme/api', assignees: ['octo-nexus'] },
			// Time Spent ya tenía 2 h apuntadas a mano.
			values: { PVTSSF_status: 'opt_doing', PVTF_spent: 2 }
		});

		await byTestId('nav-settings').click();
		await byTestId('github-token-input').setValue('ghp_e2e_time');
		await byTestId('github-connect').click();
		await byTestId('project-add').click();
		await expect($$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-time-spent')).toHaveValue('PVTF_spent');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText('1 nuevas · 0 actualizadas · 0 quitadas · 0 fuera del filtro');
		expect(setItemNumberRequests()).toEqual([]);
		await byTestId('nav-home').click();
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(1);
	});

	it('imputar sin minutos muestra un error y no guarda nada', async () => {
		await byTestId('task-log').click();
		await expect(byTestId('home-error')).toBeDisplayed();
	});

	it('el cronómetro se inicia y se para desde la tarea', async () => {
		await byTestId('task-timer-start').click();
		await expect(byTestId('task-timer-stop')).toBeDisplayed();
		await byTestId('task-timer-stop').click();
		await expect(byTestId('task-timer-start')).toBeDisplayed();
	});

	it('al sincronizar, GitHub recibe la base más lo imputado en Nexus', async () => {
		await byTestId('task-log-minutes').setValue('30');
		await byTestId('task-log').click();
		await expect(byTestId('home-error')).not.toBeExisting();

		await byTestId('nav-settings').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('tiempo subido en 1'));
		expect(setItemNumberRequests().at(-1)).toMatchObject({
			token: 'ghp_e2e_time',
			variables: { project: 'PVT_sprint', item: 'PVTI_1', field: 'PVTF_spent', value: 2.5 }
		});
		expect(fakeGitHub().itemValue('PVTI_1', 'PVTF_spent')).toBe(2.5);
	});

	it('volver a sincronizar sin imputar más no escribe otra vez', async () => {
		const before = setItemNumberRequests().length;
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText('0 nuevas · 0 actualizadas · 0 quitadas · 0 fuera del filtro');
		expect(setItemNumberRequests().length).toBe(before);
		expect(fakeGitHub().itemValue('PVTI_1', 'PVTF_spent')).toBe(2.5);
	});
});
