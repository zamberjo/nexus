import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, dragTo, fakeGitHub, textsOf } from '../support';

function issue(number: number, title: string, assignees: string[]): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees },
		values: { PVTSSF_status: 'opt_todo', PVTF_estimate: 2 }
	};
}

async function paletteFor(text: string): Promise<void> {
	await blur();
	await browser.keys([KEY.ctrl, 'k']);
	await expect(byTestId('palette-input')).toBeFocused();
	await browser.keys(text);
	await browser.waitUntil(async () => (await allByTestId('palette-action')).length > 0, { timeoutMsg: 'no actions for the first task' });
}

const action = (label: string) => browser.$(`[data-testid="palette-action"][data-value="${label}"]`);
const option = (label: string) => browser.$(`[data-testid="palette-option"][data-value="${label}"]`);

/**
 * Task actions from the Command Palette, without the mouse: move to a column,
 * estimate and assign, each in its submenu, and the change reaching GitHub.
 */
describe('Command Palette actions', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_palette', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Arreglar login con SSO', ['octo-nexus']));
		github.addItem('PVT_sprint', issue(2, 'Revisar logs', ['octo-nexus', 'marta-r']));
		await appReady();
		await connectGitHub('ghp_e2e_palette');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
	});

	it('offers actions on the task it found', async () => {
		await paletteFor('login');
		expect(await allByTestId('palette-action').map((a) => a.getAttribute('data-value'))).toEqual([
			'Abrir en el panel',
			'Cronometrar',
			'Deep Work',
			'Planificar para hoy',
			'Mover a columna…',
			'Asignar a…',
			'Abrir en GitHub',
			'Estimar…'
		]);
	});

	it('Mover a columna… opens a submenu with the columns and moves the task on GitHub', async () => {
		await action('Mover a columna…').click();
		await expect(byTestId('palette')).toHaveAttribute('data-mode', 'move');
		expect(await allByTestId('palette-option').map((o) => o.getAttribute('data-value'))).toEqual(['Todo', 'In Progress', 'Done']);
		await option('In Progress').click();
		await expect(byTestId('palette')).not.toBeExisting();
		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', 'PVTSSF_status') === 'opt_doing', { timeoutMsg: 'GitHub never moved the issue' });
	});

	it('Esc in a submenu goes back to the actions without closing the palette', async () => {
		await paletteFor('login');
		await action('Estimar…').click();
		await expect(byTestId('palette')).toHaveAttribute('data-mode', 'estimate');
		await browser.keys(KEY.escape);
		await expect(byTestId('palette')).toHaveAttribute('data-mode', 'root');
		await browser.keys(KEY.escape);
		await expect(byTestId('palette')).not.toBeExisting();
	});

	it('Estimar… accepts typed minutes and pushes them to GitHub in hours', async () => {
		await paletteFor('login');
		await action('Estimar…').click();
		await browser.keys('90');
		await expect(allByTestId('palette-option')[0]).toHaveAttribute('data-value', '90 minutos (1h 30m)');
		await browser.keys(KEY.enter);
		await expect(byTestId('palette')).not.toBeExisting();
		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', 'PVTF_estimate') === 1.5, { timeoutMsg: 'GitHub never got the estimate' });
	});

	it('Asignar a… assigns on GitHub someone who already appears on other tasks', async () => {
		await paletteFor('login');
		await action('Asignar a…').click();
		await expect(byTestId('palette')).toHaveAttribute('data-mode', 'assign');
		expect(await allByTestId('palette-option').map((o) => o.getAttribute('data-value'))).toEqual(['@octo-nexus', '@marta-r']);
		await option('@marta-r').click();
		await expect(byTestId('palette')).not.toBeExisting();
		await browser.waitUntil(async () => fakeGitHub().issueAssignees('I_1')?.join(',') === 'octo-nexus,marta-r', {
			timeoutMsg: `GitHub never got the assignee (${fakeGitHub().issueAssignees('I_1')?.join(',')})`
		});
	});

	it('on the Kanban, dragging a card to another column moves it at once and on GitHub', async () => {
		await blur();
		await browser.keys([KEY.alt, '3']);
		await expect(allByTestId('kanban-card')).toBeElementsArrayOfSize(2);
		const taskId = await browser.execute(() =>
			[...document.querySelectorAll('[data-testid="kanban-card"]')]
				.find((c) => c.querySelector('[data-testid="kanban-card-title"]')?.textContent?.trim() === 'Revisar logs')
				?.getAttribute('data-task-id')
		);
		expect(taskId).toBeTruthy();
		await dragTo(`[data-testid="kanban-card"][data-task-id="${taskId}"]`, '[data-testid="kanban-column"][data-option-id="opt_doing"]');
		await expect(browser.$(`[data-testid="kanban-column"][data-option-id="opt_doing"] [data-task-id="${taskId}"]`)).toBeExisting();
		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_2', 'PVTSSF_status') === 'opt_doing', { timeoutMsg: 'GitHub never moved the dragged issue' });
		expect(await textsOf('toast-message')).toContain('Movida a In Progress');
	});
});
