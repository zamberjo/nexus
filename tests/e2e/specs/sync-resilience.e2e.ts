import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

function issue(number: number): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title: `Issue ${number}`, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: { PVTSSF_status: 'opt_todo' }
	};
}

/**
 * Sincronizar un Project grande cuando GitHub corta las consultas pesadas con
 * un 200 sin cuerpo, y que una columna creada en GitHub después de configurar
 * el Project aparezca y reciba sus tareas.
 */
describe('Sincronización con un Project grande y columnas que cambian', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_resilience', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		for (let n = 1; n <= 30; n++) github.addItem('PVT_sprint', issue(n));
		// Como GitHub con un Project pesado: páginas de más de 30 items vuelven vacías.
		github.emptyResponseAbovePageSize = 30;
		await appReady();
		await connectGitHub('ghp_e2e_resilience');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
	});

	it('descarga todas las issues aunque GitHub corte las páginas grandes', async () => {
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('30 nuevas'), { wait: 20_000 });
		const sizes = fakeGitHub()
			.requests.filter((r) => r.operation === 'ProjectItems')
			.map((r) => (r.variables as { first: number }).first);
		// 100 y 50 fallan tres veces cada una (Rust reintenta) y luego bajan a 25.
		expect(sizes).toEqual([100, 100, 100, 50, 50, 50, 25, 25]);
	});

	it('una opción de Status creada en GitHub aparece como columna con la tarea que se movió a ella', async () => {
		const github = fakeGitHub();
		github.setFieldOptions('PVT_sprint', 'PVTSSF_status', [
			{ id: 'opt_todo', name: 'Todo' },
			{ id: 'opt_doing', name: 'In Progress' },
			{ id: 'opt_review', name: 'In Review' },
			{ id: 'opt_done', name: 'Done' }
		]);
		github.updateItem('PVTI_7', (i) => ({ ...i, values: { ...i.values, PVTSSF_status: 'opt_review' } }));
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 actualizadas'), { wait: 20_000 });

		await byTestId('nav-project').click();
		// Done no se sincroniza (filtro por defecto) y se oculta: la columna nueva sí aparece.
		await expect(allByTestId('kanban-column')).toBeElementsArrayOfSize(3);
		expect(await textsOf('kanban-column-name')).toEqual(['Todo', 'In Progress', 'In Review']);
		const review = browser.$('[data-testid="kanban-column"][data-option-id="opt_review"]');
		const titles = await review.$$('[data-testid="kanban-card-title"]').map(async (t) => String(await t.getProperty('textContent')).trim());
		expect(titles).toEqual(['Issue 7']);
	});
});
