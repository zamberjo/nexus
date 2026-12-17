import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, openTimeLog, clickRowAction, openSettings } from '../support';

const issue: FakeProjectItem = {
	id: 'PVTI_5',
	content: {
		type: 'Issue',
		id: 'I_5',
		number: 5,
		title: 'Migrar a Postgres',
		repository: 'acme/api',
		assignees: ['octo-nexus'],
		labels: [{ name: 'backend', color: '1d76db' }],
		pullRequests: [{ id: 'PR_9', number: 9, title: 'Migración', repository: 'acme/api', state: 'OPEN', updatedAt: '2026-11-20T10:00:00Z' }]
	},
	values: { PVTSSF_status: 'opt_todo', PVTF_estimate: 2 }
};

/** Botones y enlaces visibles sin `data-tip` (descritos para el mensaje de error). */
async function withoutTip(): Promise<string[]> {
	return browser.execute(() => {
		const visible = (el: Element) => {
			const r = el.getBoundingClientRect();
			return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
		};
		return [...document.querySelectorAll('button, a[href]')]
			.filter((el) => visible(el) && (el.getAttribute('data-tip') ?? '').trim() === '')
			.map((el) => `${el.tagName.toLowerCase()} ${el.getAttribute('data-testid') ?? ''} «${(el.textContent ?? '').trim().slice(0, 40) || el.getAttribute('aria-label')}»`);
	});
}

async function expectAllTipped(screen: string): Promise<void> {
	const missing = await withoutTip();
	expect({ screen, missing }).toEqual({ screen, missing: [] });
}

/**
 * Todo botón y todo enlace explica en su tooltip qué hace: se recorren las
 * pantallas con datos y se buscan los que no tienen `data-tip`.
 */
describe('Tooltips en todos los botones y enlaces', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_tips', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		await appReady();
		await connectGitHub('ghp_e2e_tips');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-new-title').setValue('Tarea local');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		await clickRowAction('task-plan', (await allByTestId('task-row'))[0]!);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
	});

	it('Hoy', async () => {
		await expectAllTipped('Hoy');
		await byTestId('plan-row').$('[data-testid="task-estimate"]').click();
		await expectAllTipped('Hoy · selector de estimación');
		await browser.keys(KEY.escape);
	});

	it('detalle de una tarea', async () => {
		await byTestId('plan-row').$('[data-testid="task-title"]').click();
		await expect(byTestId('drawer')).toBeDisplayed();
		await expectAllTipped('detalle');
		await openTimeLog();
		await expectAllTipped('detalle · imputar tiempo');
		await byTestId('entry-new-date-toggle').click();
		await expectAllTipped('detalle · calendario');
		await browser.keys(KEY.escape);
		await byTestId('drawer-close').click();
	});

	it('Bandeja en lista, tabla y roadmap, con filtros', async () => {
		await blur();
		await browser.keys([KEY.alt, '2']);
		await expect(allByTestId('inbox-row')).toBeElementsArrayOfSize(2);
		await expectAllTipped('Bandeja · lista');
		await byTestId('filter-add').click();
		await expectAllTipped('Bandeja · añadir filtro');
		await browser.keys(KEY.escape);
		await (await allByTestId('row-select'))[0]!.click();
		await expectAllTipped('Bandeja · selección');
		await browser.keys(KEY.escape);
		await byTestId('layout-table').click();
		await expectAllTipped('Bandeja · tabla');
		await byTestId('layout-roadmap').click();
		await expectAllTipped('Bandeja · roadmap');
	});

	it('Kanban', async () => {
		await blur();
		await browser.keys([KEY.alt, '3']);
		await expect(allByTestId('kanban-card')).toBeElementsArrayOfSize(1);
		await expectAllTipped('Kanban');
	});

	it('Ajustes, en cada una de sus seis subpáginas', async () => {
		for (const section of ['apariencia', 'preferencias', 'cuenta', 'projects', 'inbox', 'datos'] as const) {
			await openSettings(section);
			if (section === 'projects') await expect(byTestId('project-sync')).toBeDisplayed();
			await expectAllTipped(`Ajustes · ${section}`);
		}
		await byTestId('reset-open').scrollIntoView();
		await byTestId('reset-open').click();
		await expectAllTipped('Ajustes · borrar datos');
	});

	it('el tooltip de «Completar» explica qué hace', async () => {
		await byTestId('nav-home').click();
		await byTestId('plan-row').$('[data-testid="task-title"]').click();
		await byTestId('detail-complete').moveTo();
		await expect(byTestId('tooltip')).toHaveText(expect.stringContaining('Marca la tarea como hecha'));
	});
});
