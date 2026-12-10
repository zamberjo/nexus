import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, blur, byTestId, commitInput, pickDayFromToday, reloadApp, textsOf, openTimeLog } from '../support';

const taskParam = async () => new URL(await browser.getUrl()).searchParams.get('task');
/** Ruta de la URL; en Tauri (`tauri://localhost?…`) la raíz llega como `''`. */
const urlPath = async () => new URL(await browser.getUrl()).pathname || '/';

/** Fila de Pendientes o del plan con ese título. */
async function rowOf(title: string) {
	for (const row of await browser.$$('[data-testid="task-row"], [data-testid="plan-row"]')) {
		const text = String(await row.$('[data-testid="task-title"]').getProperty('textContent')).trim();
		if (text === title) return row;
	}
	throw new Error(`no row for ${title}`);
}

/**
 * Drawer de detalle y avisos: abrir una tarea sin salir de la vista, pasar
 * a la vecina con j/k, editarla, cerrarla con Esc o ampliarla, y deshacer
 * acciones desde el aviso o con Ctrl+Z.
 */
describe('Drawer de detalle y deshacer', () => {
	before(async () => {
		await appReady();
		for (const title of ['Uno', 'Dos', 'Tres']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(3);
	});

	it('abrir una tarea muestra su detalle sobre la vista, que sigue ahí', async () => {
		await (await rowOf('Dos')).$('[data-testid="task-title"]').click();
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Dos');
		await expect(byTestId('drawer-position')).toHaveText('2 de 3');
		await expect(byTestId('day-title')).toBeDisplayed();
		expect(await urlPath()).toBe('/');
		expect(await taskParam()).not.toBeNull();
	});

	it('j y k pasan a la tarea siguiente y a la anterior sin cerrar', async () => {
		await blur();
		await browser.keys('j');
		await expect(byTestId('detail-title')).toHaveText('Tres');
		await expect(byTestId('drawer-position')).toHaveText('3 de 3');
		await browser.keys('k');
		await expect(byTestId('detail-title')).toHaveText('Dos');
	});

	it('prioridad y fecha límite se guardan y el drawer sigue abierto al recargar', async () => {
		await byTestId('detail-priority').selectByAttribute('value', 'high');
		await expect(byTestId('detail-due-toggle')).toHaveText('Sin fecha');
		await pickDayFromToday('detail-due', 1);
		await expect(byTestId('detail-priority')).toHaveValue('high');
		await reloadApp();
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Dos');
		await expect(byTestId('detail-priority')).toHaveValue('high');
		const tomorrow = new Date();
		tomorrow.setDate(tomorrow.getDate() + 1);
		const iso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
		await expect(byTestId('detail-due')).toHaveAttribute('data-value', iso);
	});

	it('«Quitar» deja la tarea sin fecha límite', async () => {
		await byTestId('detail-due-toggle').click();
		await byTestId('detail-due-clear').click();
		await expect(byTestId('detail-due-toggle')).toHaveText('Sin fecha');
		await reloadApp();
		await expect(byTestId('detail-due-toggle')).toHaveText('Sin fecha');
	});

	it('Esc lo cierra', async () => {
		await blur();
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
		expect(await taskParam()).toBeNull();
	});

	it('se puede abrir a pantalla completa', async () => {
		await (await rowOf('Uno')).$('[data-testid="task-title"]').click();
		await byTestId('drawer-expand').click();
		await browser.waitUntil(async () => (await urlPath()).startsWith('/tasks/'));
		await expect(byTestId('detail-title')).toHaveText('Uno');
		await expect(byTestId('drawer')).not.toBeExisting();
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(3);
	});

	it('completar avisa con «Deshacer», que la reabre', async () => {
		await (await rowOf('Uno')).$('[data-testid="task-plan"]').click();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		await (await rowOf('Uno')).$('[data-testid="task-complete"]').click();
		await expect(byTestId('toast-message')).toHaveText('Completada «Uno»');
		await expect((await rowOf('Uno')).$('[data-testid="task-complete"]')).toBeSelected();
		await byTestId('toast-action').click();
		await expect((await rowOf('Uno')).$('[data-testid="task-complete"]')).not.toBeSelected();
	});

	it('Ctrl+Z deshace quitar una tarea del plan', async () => {
		await (await rowOf('Uno')).$('[data-testid="plan-remove"]').click();
		await expect(byTestId('plan-empty')).toBeDisplayed();
		await blur();
		await browser.keys([KEY.ctrl, 'z']);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('toast')).toEqual([]);
	});

	it('borrar un bloque de tiempo se puede deshacer', async () => {
		await (await rowOf('Dos')).$('[data-testid="task-title"]').click();
		await openTimeLog();
		await byTestId('entry-new-start').setValue('9:00');
		await byTestId('entry-new-end').setValue('10:00');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('1h');
		await byTestId('entry-delete').click();
		await expect(byTestId('detail-tracked')).toHaveText('0m');
		await expect(byTestId('toast-message')).toHaveText('Bloque borrado');
		await byTestId('toast-action').click();
		await expect(byTestId('detail-tracked')).toHaveText('1h');
	});
});
