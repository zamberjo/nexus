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
		await byTestId('task-new-title').setValue('Revisar contrato');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(4);
	});

	const row = (title: string) =>
		browser.execute((t) => {
			const r = [...document.querySelectorAll('[data-testid="unestimated-row"]')].find((x) => x.querySelector('[data-testid="unestimated-title"]')?.textContent?.trim() === t);
			return r === undefined ? null : { estimated: r.getAttribute('data-estimated'), skipped: r.getAttribute('data-skipped'), selected: r.getAttribute('data-selected') };
		}, title);

	it('la barra lateral avisa de cuántas tareas tuyas están sin estimar', async () => {
		await expect(byTestId('nav-unestimated-count')).toHaveText('3');
	});

	it('Alt+5 abre el panel con ellas, sin las ya estimadas, y el progreso a cero', async () => {
		await blur();
		await browser.keys([KEY.alt, '5']);
		await expect(allByTestId('unestimated-row')).toBeElementsArrayOfSize(3);
		expect(await titles()).toEqual(['Migrar a Postgres', 'Escribir informe', 'Revisar contrato']);
		await expect(byTestId('unestimated-progress-text')).toHaveText('0 de 3 estimadas');
	});

	it('un clic en una píldora la estima: se queda con su check, avanza el progreso y llega a GitHub', async () => {
		await (await allByTestId('unestimated-row'))[0]!.$('[data-testid="unestimated-preset"][data-minutes="60"]').click();
		await browser.waitUntil(async () => (await row('Migrar a Postgres'))?.estimated === 'true', { timeoutMsg: 'the row was not marked as estimated' });
		await expect(allByTestId('unestimated-row')).toBeElementsArrayOfSize(3);
		await expect(byTestId('unestimated-check')).toBeDisplayed();
		await expect(byTestId('unestimated-progress-text')).toHaveText('1 de 3 estimadas');
		await expect(byTestId('unestimated-progress-sum')).toHaveText('1h');
		await expect(byTestId('nav-unestimated-count')).toHaveText('2');
		await browser.waitUntil(async () => fakeGitHub().itemValue('PVTI_1', 'PVTF_estimate') === 1, { timeoutMsg: 'GitHub never got the estimate' });
	});

	it('S omite la seleccionada y pasa a la siguiente; E escribe otra cantidad', async () => {
		// Al estimar, la selección pasa sola a la siguiente sin estimar.
		await browser.waitUntil(async () => (await row('Escribir informe'))?.selected === 'true', { timeoutMsg: 'the selection did not move on' });
		await blur();
		await browser.keys('s');
		await browser.waitUntil(async () => (await row('Escribir informe'))?.skipped === 'true', { timeoutMsg: 'S did not skip the row' });
		expect((await row('Revisar contrato'))?.selected).toBe('true');
		await browser.keys('e');
		const custom = (await allByTestId('unestimated-row'))[2]!.$('[data-testid="unestimated-custom"]');
		await expect(custom).toBeFocused();
		await browser.keys('1h30'.split(''));
		await browser.keys(KEY.enter);
		await browser.waitUntil(async () => (await row('Revisar contrato'))?.estimated === 'true', { timeoutMsg: 'the typed estimate was not saved' });
		await expect(byTestId('unestimated-progress-text')).toHaveText('2 de 3 estimadas');
		await expect(byTestId('unestimated-progress-sum')).toHaveText('2h 30m');
	});

	it('con el teclado, 2 estima la omitida; todo estimado lo dice, y al volver «Todo está estimado» lleva a Hoy', async () => {
		await blur();
		await browser.keys('k');
		await browser.waitUntil(async () => (await row('Escribir informe'))?.selected === 'true');
		await browser.keys('2');
		await browser.waitUntil(async () => (await row('Escribir informe'))?.estimated === 'true', { timeoutMsg: '2 did not estimate it' });
		await expect(byTestId('unestimated-done')).toBeDisplayed();
		await expect(byTestId('nav-unestimated-count')).not.toBeExisting();
		await blur();
		await browser.keys([KEY.alt, '1']);
		await appReady();
		await blur();
		await browser.keys([KEY.alt, '5']);
		await expect(byTestId('unestimated-empty')).toHaveText(expect.stringContaining('Todo está estimado'));
		await byTestId('unestimated-go-today').click();
		await appReady();
		// «Ya estimada» (2h desde GitHub) y ahora también «Escribir informe».
		const twoHours = async () =>
			browser.execute(() => [...document.querySelectorAll('[data-testid="task-estimate"]')].filter((e) => e.getAttribute('data-minutes') === '120').length);
		await browser.waitUntil(async () => (await twoHours()) === 2, { timeoutMsg: 'Today never showed both tasks estimated at 2h' });
	});
});
