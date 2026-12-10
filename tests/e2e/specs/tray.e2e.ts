import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, expectTextContent, invokeTauri, traySnapshot, trayMenu, clickRowAction } from '../support';

const menuIds = async () => (await traySnapshot()).entries.flatMap((e) => (e.id === null ? [] : [e.id]));
const windowVisible = () => invokeTauri<boolean>('plugin:window|is_visible', { label: 'main' });

async function rowOf(title: string) {
	for (const row of await browser.$$('[data-testid="task-row"], [data-testid="plan-row"]')) {
		if (String(await row.$('[data-testid="task-title"]').getProperty('textContent')).trim() === title) return row;
	}
	throw new Error(`no row ${title}`);
}

/**
 * Icono en la bandeja del sistema: enseña la tarea en marcha con su tiempo y
 * su menú pausa, reanuda, completa o arranca una tarea del plan. Cerrar la
 * ventana la esconde; se vuelve con «Abrir Nexus».
 */
describe('Bandeja del sistema', () => {
	before(async () => {
		await appReady();
		for (const title of ['Informe trimestral', 'Revisar contrato']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		for (const title of ['Informe trimestral', 'Revisar contrato']) await clickRowAction('task-plan', await rowOf(title));
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(2);
	});

	it('sin cronómetro, el menú ofrece arrancar cualquier tarea del plan', async () => {
		await browser.waitUntil(async () => (await menuIds()).filter((id) => id.startsWith('start:')).length === 2, { timeoutMsg: 'the tray never listed the plan' });
		const snapshot = await traySnapshot();
		expect(snapshot.title).toBeNull();
		expect(snapshot.entries.map((e) => e.label)).toEqual(expect.arrayContaining(['Sin cronómetro en marcha', 'local Informe trimestral', 'local Revisar contrato', 'Abrir Nexus', 'Salir']));
		expect(await menuIds()).not.toContain('resume');
	});

	it('arrancar desde el menú cronometra esa tarea, y la bandeja enseña cuál y cuánto lleva', async () => {
		const start = (await traySnapshot()).entries.find((e) => e.label === 'local Revisar contrato')!.id!;
		await trayMenu(start);
		await expectTextContent('timer-task', 'Revisar contrato');
		await browser.waitUntil(async () => (await traySnapshot()).title === 'Revisar contrato · 0:00', { timeoutMsg: 'the tray title never showed the running task' });
		expect(await menuIds()).toEqual(expect.arrayContaining(['pause', 'complete']));
		expect((await traySnapshot()).entries[0]!.label).toMatch(/^▶ local Revisar contrato · 0:00$/);
	});

	it('Pausar y Reanudar desde el menú', async () => {
		await trayMenu('pause');
		await expect(byTestId('timer-resume')).toBeDisplayed();
		await browser.waitUntil(async () => (await traySnapshot()).title === null);
		expect(await menuIds()).toContain('resume');
		await trayMenu('resume');
		await expectTextContent('timer-task', 'Revisar contrato');
	});

	it('Completar desde el menú completa la tarea en marcha y para su cronómetro', async () => {
		await trayMenu('complete');
		await expect(byTestId('timer-resume')).toBeDisplayed();
		await expect(byTestId('toast-message')).toHaveText('Completada «Revisar contrato»');
		await browser.waitUntil(async () => (await menuIds()).filter((id) => id.startsWith('start:')).length === 1, { timeoutMsg: 'the completed task is still offered in the tray' });
	});

	it('cerrar la ventana la esconde (el cronómetro sigue) y «Abrir Nexus» la devuelve', async () => {
		await (await rowOf('Informe trimestral')).$('[data-testid="task-timer-start"]').click();
		await expectTextContent('timer-task', 'Informe trimestral');
		await browser.execute(() => {
			void (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke('plugin:window|close', { label: 'main' });
		});
		await browser.waitUntil(async () => !(await windowVisible()), { timeoutMsg: 'closing did not hide the window' });
		expect((await traySnapshot()).title).toMatch(/^Informe trimestral · 0:0\d$/);
		await trayMenu('open');
		await browser.waitUntil(windowVisible, { timeoutMsg: '«Abrir Nexus» did not show the window' });
		await expectTextContent('timer-task', 'Informe trimestral');
	});
});
