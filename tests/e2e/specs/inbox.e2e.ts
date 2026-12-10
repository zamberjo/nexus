import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, clickRowAction, commitInput, connectGitHub, dragTo, fakeGitHub, fillInput, pickDayFromToday, reloadApp, textsOf } from '../support';

function issue(number: number, title: string, status: string, labels: string[], estimateHours: number | null, inReview = false): FakeProjectItem {
	const values: Record<string, string | number> = { PVTSSF_status: status };
	if (estimateHours !== null) values['PVTF_estimate'] = estimateHours;
	return {
		id: `PVTI_${number}`,
		content: {
			type: 'Issue',
			id: `I_${number}`,
			number,
			title,
			repository: 'acme/api',
			assignees: ['octo-nexus'],
			labels: labels.map((name) => ({ name, color: name === 'bug' ? 'd73a4a' : '1d76db' })),
			pullRequests: inReview
				? [{ id: `PR_${number}`, number: number + 100, title: 'fix', repository: 'acme/api', state: 'OPEN', reviewDecision: 'REVIEW_REQUIRED', updatedAt: '2026-11-02T10:00:00Z' }]
				: []
		},
		values
	};
}

const rowTitles = (testId: 'inbox-title' | 'table-title') => textsOf(testId);
const urlParam = async (key: string) => new URL(await browser.getUrl()).searchParams.get(key);

/** Fecha civil local dentro de `days` días, como la escribe un `<input type="date">`. */
function inDays(days: number): string {
	const d = new Date();
	d.setDate(d.getDate() + days);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Bandeja: todas las tareas en Lista, Tabla o Roadmap, con filtros
 * combinables que sobreviven al cambio de vista, y vistas guardadas en la
 * barra lateral.
 */
describe('Bandeja con vistas, filtros y vistas guardadas', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_inbox', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Arreglar login con SSO', 'opt_todo', ['bug', 'auth'], 3, true));
		github.addItem('PVT_sprint', issue(2, 'Timeout en la exportación CSV', 'opt_doing', ['bug'], 2));
		github.addItem('PVT_sprint', issue(3, 'Documentar endpoints', 'opt_todo', ['docs'], null));
		await appReady();
		await connectGitHub('ghp_e2e_inbox');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('3 nuevas'));
		// Una tarea local con fecha límite, para el roadmap.
		await byTestId('nav-home').click();
		await byTestId('task-new-title').setValue('Preparar demo');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(4);
		const demo = (await allByTestId('task-row'))[3]!;
		await demo.$('[data-testid="task-title"]').click();
		await pickDayFromToday('detail-due', 3);
		await byTestId('drawer-close').click();
	});

	it('Alt+2 abre la Bandeja en lista, agrupada por columna en el orden de GitHub', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(4);
		expect(await textsOf('inbox-group-name')).toEqual(['Todo', 'In Progress', 'Tareas locales']);
		expect(await textsOf('label')).toContain('bug');
	});

	it('j y Enter abren la tarea en el drawer', async () => {
		await blur();
		await browser.keys('j');
		await browser.keys(KEY.enter);
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Arreglar login con SSO');
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
	});

	it('un filtro por label deja solo esas tareas y se ve como chip', async () => {
		await byTestId('filter-add').click();
		await browser.$('[data-testid="filter-kind"][data-kind="label"]').click();
		await browser.$('[data-testid="filter-option"][data-value="bug"]').click();
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(2);
		expect(await textsOf('filter-chip-value')).toEqual(['bug']);
		await blur();
		await browser.keys(KEY.escape);
	});

	it('V T cambia a tabla conservando el filtro; las columnas ordenan', async () => {
		await blur();
		await browser.keys('v');
		await browser.keys('t');
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
		expect(await textsOf('filter-chip-value')).toEqual(['bug']);
		await byTestId('sort-estimate').click();
		expect(await rowTitles('table-title')).toEqual(['Timeout en la exportación CSV', 'Arreglar login con SSO']);
		await byTestId('sort-estimate').click();
		expect(await rowTitles('table-title')).toEqual(['Arreglar login con SSO', 'Timeout en la exportación CSV']);
	});

	it('guardar la vista la añade a la barra lateral con su número de tareas', async () => {
		await byTestId('view-save').click();
		await byTestId('view-name').setValue('Bugs');
		await browser.keys(KEY.enter);
		await expect(allByTestId('nav-saved-view')).toBeElementsArrayOfSize(1);
		expect(await textsOf('saved-view-name')).toEqual(['Bugs']);
		expect(await textsOf('saved-view-count')).toEqual(['2']);
	});

	it('quitar el chip muestra todo; la vista guardada lo recupera, también tras recargar', async () => {
		await byTestId('filter-chip-remove').click();
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(4);
		await byTestId('nav-saved-view').click();
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
		expect(await textsOf('filter-chip-value')).toEqual(['bug']);
		expect(await urlParam('sort')).toBe('estimate');
		await reloadApp();
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
		await expect(byTestId('breadcrumb')).toHaveText(expect.stringContaining('Bugs'));
	});

	it('la búsqueda filtra dentro de la vista', async () => {
		await byTestId('inbox-search').setValue('csv');
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(1);
		await fillInput('inbox-search', ''); // clearValue no dispara `input` en WebKit
		await expect(allByTestId('table-row')).toBeElementsArrayOfSize(2);
	});

	it('el roadmap pinta las tareas con fecha límite y deja las demás en «Sin fecha límite»', async () => {
		await byTestId('filter-chip-remove').click();
		await byTestId('layout-roadmap').click();
		await expect(allByTestId('roadmap-bar')).toBeElementsArrayOfSize(1);
		await expect(byTestId('roadmap-undated-count')).toHaveText('3');
		await expect(allByTestId('roadmap-undated-chip')).toBeElementsArrayOfSize(3);
	});

	it('arrastrar una tarea de «Sin fecha límite» a una semana le pone esa fecha', async () => {
		await dragTo('[data-testid="roadmap-undated-chip"]:nth-child(1)', '[data-testid="roadmap-week"][data-week="2"]');
		await expect(allByTestId('roadmap-bar')).toBeElementsArrayOfSize(2, { wait: 10_000 });
		await expect(byTestId('roadmap-undated-count')).toHaveText('2');
	});

	it('si nada cumple los filtros, lo dice y deja quitarlos', async () => {
		await byTestId('layout-list').click();
		await byTestId('filter-add').click();
		await byTestId('filter-unestimated').click();
		await byTestId('filter-add').click();
		await browser.$('[data-testid="filter-kind"][data-kind="label"]').click();
		await browser.$('[data-testid="filter-option"][data-value="bug"]').click();
		await expect(byTestId('inbox-empty')).toBeDisplayed();
		await blur();
		await browser.keys(KEY.escape);
		await byTestId('inbox-clear').click();
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(4);
	});

	it('la lista agrupa por columna con lo estimado de cada grupo, y un grupo se pliega', async () => {
		await expect(byTestId('inbox-estimated')).toBeDisplayed();
		const groups = await allByTestId('inbox-group-header');
		const before = (await allByTestId('inbox-row')).length;
		await groups[0]!.$('[data-testid="inbox-group-toggle"]').click();
		await browser.waitUntil(async () => (await allByTestId('inbox-row')).length < before, { timeoutMsg: 'folding a group did not hide its rows' });
		await groups[0]!.$('[data-testid="inbox-group-toggle"]').click();
		await browser.waitUntil(async () => (await allByTestId('inbox-row')).length === before);
	});

	it('en cómoda, «+ día» planifica la tarea para hoy', async () => {
		await byTestId('density-comfortable').click();
		const row = (await allByTestId('inbox-row'))[0]!;
		await clickRowAction('inbox-plan', row);
		await browser.waitUntil(async () => (await textsOf('toast')).includes('Planificada para hoy'), { timeoutMsg: '+ día did not plan the task' });
		await byTestId('density-compact').click();
	});

	it('una vista guardada se puede borrar', async () => {
		await byTestId('nav-saved-view').moveTo();
		await byTestId('saved-view-delete').click();
		await expect(allByTestId('nav-saved-view')).toBeElementsArrayOfSize(0);
	});
});
