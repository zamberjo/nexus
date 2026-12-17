import { $$, expect } from '@wdio/globals';
import type { FakeProjectItem, FakePullRequest } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { byTestId, connectGitHub, fakeGitHub, nonSyncRequestsSince, openSettings, openedInBrowser, reloadApp } from '../support';

function issue(
	number: number,
	title: string,
	status: string,
	assignees: string[] = ['octo-nexus'],
	state: 'OPEN' | 'CLOSED' = 'OPEN',
	pullRequests: FakePullRequest[] = []
): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', state, assignees, pullRequests },
		values: { PVTSSF_status: status, PVTF_estimate: 1.5 }
	};
}

/**
 * Texto de cada elemento con ese testid. Usa `textContent` porque `getText` de
 * WebKitWebDriver devuelve "" en texto con `truncate` (overflow + nowrap),
 * aunque se vea. Que se ve lo comprueba `toBeDisplayed` en cada test.
 */
const texts = (testId: string) => $$(`[data-testid="${testId}"]`).map(async (e) => String(await e.getProperty('textContent')).trim());

/**
 * Sincronizar un Project de punta a punta: botón en Ajustes → core → Rust →
 * GitHub falso → tareas en SQLite → lista de la pantalla principal.
 */
describe('Sincronizar las issues de un Project', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_pull', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Arreglar login', 'opt_todo'));
		github.addItem('PVT_sprint', issue(2, 'De otra persona', 'opt_todo', ['someone-else']));
		github.addItem('PVT_sprint', issue(3, 'Ya terminada', 'opt_done'));
		github.addItem(
			'PVT_sprint',
			issue(4, 'Revisar API', 'opt_doing', ['octo-nexus'], 'OPEN', [
				{ id: 'PR_7', number: 7, title: 'API v2', repository: 'acme/api', state: 'OPEN', reviewDecision: 'REVIEW_REQUIRED', updatedAt: '2026-11-02T10:00:00Z' }
			])
		);

		await connectGitHub('ghp_e2e_pull');
		await byTestId('project-add').click();
		await expect($$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await expect(byTestId('project-last-pulled')).toHaveText('Nunca sincronizado');
	});

	it('importa las issues abiertas asignadas a mí que no están en Done', async () => {
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText('2 nuevas · 0 actualizadas · 0 quitadas · 2 fuera del filtro');
		await expect(byTestId('project-last-pulled')).toHaveText(expect.stringContaining('Última sincronización:'));
		// Lista ligera de todos los items y el detalle solo de las que se importan, con el token de la cuenta.
		const byOperation = (operation: string) => fakeGitHub().requests.filter((r) => r.operation === operation).at(-1);
		expect(byOperation('ProjectItems')).toMatchObject({ token: 'ghp_e2e_pull' });
		expect(byOperation('ItemDetails')).toMatchObject({ token: 'ghp_e2e_pull' });
	});

	it('la pantalla principal muestra las tareas con su issue y su columna', async () => {
		await byTestId('nav-home').click();
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(2);
		await expect(byTestId('open-tasks')).toBeDisplayed();
		expect(await texts('task-issue')).toEqual(['acme/api#1', 'acme/api#4']);
		expect(await texts('task-title')).toEqual(['Arreglar login', 'Revisar API']);
		expect(await texts('task-column')).toEqual(['Todo', 'In Progress']);
		expect(await texts('task-pr')).toEqual(['#7 en revisión']);
		await byTestId('task-pr').click();
		await browser.waitUntil(async () => openedInBrowser().includes('https://github.com/acme/api/pull/7'), { timeoutMsg: 'the PR was never opened in the browser' });
	});

	it('al volver a sincronizar, la que pasa a Done desaparece y la renombrada se actualiza', async () => {
		fakeGitHub().updateItem('PVTI_1', () => issue(1, 'Arreglar login', 'opt_done', ['octo-nexus'], 'CLOSED'));
		fakeGitHub().updateItem('PVTI_4', () =>
			issue(4, 'Revisar API v2', 'opt_doing', ['octo-nexus'], 'OPEN', [
				{ id: 'PR_7', number: 7, title: 'API v2', repository: 'acme/api', state: 'MERGED', updatedAt: '2026-11-03T10:00:00Z' }
			])
		);
		await openSettings('projects');
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText('0 nuevas · 1 actualizadas · 1 quitadas · 2 fuera del filtro');

		await byTestId('nav-home').click();
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(1);
		expect(await texts('task-title')).toEqual(['Revisar API v2']);
		expect(await texts('task-pr')).toEqual(['#7 fusionada']);
	});

	it('si vuelve a pasar el filtro, vuelve a aparecer', async () => {
		fakeGitHub().updateItem('PVTI_1', () => issue(1, 'Arreglar login', 'opt_todo'));
		await openSettings('projects');
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText('1 nuevas · 0 actualizadas · 0 quitadas · 2 fuera del filtro');
		await byTestId('nav-home').click();
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(2);
		expect(await texts('task-issue')).toEqual(['acme/api#1', 'acme/api#4']);

		fakeGitHub().updateItem('PVTI_1', () => issue(1, 'Arreglar login', 'opt_done', ['octo-nexus'], 'CLOSED'));
		await openSettings('projects');
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 quitadas'));
		await byTestId('nav-home').click();
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(1);
		expect(await texts('task-issue')).toEqual(['acme/api#4']);
	});

	it('al abrir la app se sincroniza sola y trae los cambios de GitHub', async () => {
		fakeGitHub().updateItem('PVTI_1', () => issue(1, 'Arreglar login', 'opt_doing'));
		const before = fakeGitHub().requests.length;
		await reloadApp();
		await expect(byTestId('sync-status')).toHaveText(expect.stringContaining('Sincronizado a las'));
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(2);
		expect(await texts('task-issue')).toEqual(['acme/api#1', 'acme/api#4']);
		expect(await texts('task-column')).toEqual(['In Progress', 'In Progress']);
		expect(fakeGitHub().requests.slice(before).map((r) => r.operation)).toContain('ProjectItems');
		expect(nonSyncRequestsSince(before)).toEqual([]);
	});

	it('si un Project falla al sincronizar, la pantalla principal lo dice', async () => {
		fakeGitHub().rateLimitResetEpochSeconds = Math.floor(Date.now() / 1000) + 3600;
		await reloadApp();
		await expect(byTestId('sync-problem')).toHaveText(expect.stringContaining('GitHub ha limitado las peticiones'));
		await expect($$('[data-testid="task-row"]')).toBeElementsArrayOfSize(2);
		// El aviso ofrece reintentar; con GitHub de vuelta, el problema desaparece.
		await expect(byTestId('toast')).toHaveAttribute('data-kind', 'error');
		await expect(byTestId('toast-action')).toHaveText('Reintentar');
		fakeGitHub().rateLimitResetEpochSeconds = null;
		await byTestId('toast-action').click();
		await expect(byTestId('sync-problem')).not.toBeExisting();
	});
});
