import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

function issue(number: number, title: string, estimate: number | null): FakeProjectItem {
	return {
		id: `PVTI_${number}`,
		content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees: ['octo-nexus'] },
		values: estimate === null ? { PVTSSF_status: 'opt_todo' } : { PVTSSF_status: 'opt_todo', PVTF_estimate: estimate }
	};
}

const titles = () => textsOf('unestimated-title');

/**
 * Panel «Sin estimar»: lo tuyo sin estimación, con un aviso y su número en la
 * barra lateral, para estimarlo de un tirón con un clic o con el teclado.
 */
describe('Panel «Sin estimar»', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_estimate', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Migrar a Postgres', null));
		github.addItem('PVT_sprint', issue(2, 'Ya estimada', 2));
		await appReady();
		await connectGitHub('ghp_e2e_estimate');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-new-title').setValue('Escribir informe');
		await browser.keys(KEY.enter);
	});

	it('la barra lateral avisa de cuántas tareas tuyas están sin estimar', async () => {
		await expect(byTestId('nav-unestimated-count')).toHaveText('2');
	});

	it('Alt+4 abre el panel con ellas, sin las ya estimadas', async () => {
		await blur();
		await browser.keys([KEY.alt, '4']);
		await expect(allByTestId('unestimated-row')).toBeElementsArrayOfSize(2);
		expect(await titles()).toEqual(['Migrar a Postgres', 'Escribir informe']);
		await expect(byTestId('unestimated-count')).toHaveText('2');
	});

	it('un clic en una píldora la estima, sale de la lista y la estimación llega a GitHub', async () => {
		await (await allByTestId('unestimated-row'))[0]!.$('[data-testid="unestimated-preset"][data-minutes="60"]').click();
		await expect(allByTestId('unestimated-row')).toBeElementsArrayOfSize(1);
		expect(await titles()).toEqual(['Escribir informe']);
		await expect(byTestId('nav-unestimated-count')).toHaveText('1');
		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', 'PVTF_estimate') === 1, { timeoutMsg: 'GitHub never got the estimate' });
	});

	it('con el teclado, 2 pone la segunda estimación y la lista queda vacía', async () => {
		await blur();
		await browser.keys('2');
		await expect(byTestId('unestimated-empty')).toBeDisplayed();
		await expect(byTestId('nav-unestimated-count')).not.toBeExisting();
		await byTestId('nav-home').click();
		await appReady();
		// «Ya estimada» (2h desde GitHub) y ahora también «Escribir informe».
		const twoHours = async () =>
			browser.execute(() => [...document.querySelectorAll('[data-testid="task-estimate"]')].filter((e) => e.getAttribute('data-minutes') === '120').length);
		await browser.waitUntil(async () => (await twoHours()) === 2, { timeoutMsg: 'Today never showed both tasks estimated at 2h' });
	});
});
