import { browser, expect } from '@wdio/globals';
import { KEY, appReady, blur, byTestId, textsOf } from '../support';

/** `?` abre la ayuda con los atajos de teclado de cada pantalla. */
describe('Ayuda de atajos de teclado', () => {
	before(async () => {
		await appReady();
	});

	it('? la abre con los atajos agrupados por pantalla y Esc la cierra', async () => {
		await blur();
		await browser.keys('?');
		await expect(byTestId('shortcuts-help')).toBeDisplayed();
		expect(await textsOf('shortcuts-group-title')).toEqual(['En cualquier pantalla', 'Hoy', 'Bandeja', 'Sin estimar', 'Kanban', 'Detalle de una tarea', 'Command Palette']);
		await browser.keys(KEY.escape);
		await expect(byTestId('shortcuts-help')).not.toBeExisting();
	});

	it('? otra vez la cierra', async () => {
		await blur();
		await browser.keys('?');
		await expect(byTestId('shortcuts-help')).toBeDisplayed();
		await browser.keys('?');
		await expect(byTestId('shortcuts-help')).not.toBeExisting();
	});

	it('escribiendo en un campo, ? es texto y no abre la ayuda', async () => {
		await byTestId('task-new-title').click();
		await browser.keys('¿Qué?');
		await expect(byTestId('task-new-title')).toHaveValue('¿Qué?');
		await expect(byTestId('shortcuts-help')).not.toBeExisting();
	});

	it('también se abre desde la Command Palette', async () => {
		await blur();
		await browser.keys([KEY.ctrl, 'k']);
		await browser.keys('atajos');
		await browser.$('[data-testid="palette-command"][data-value="Atajos de teclado"]').click();
		await expect(byTestId('palette')).not.toBeExisting();
		await expect(byTestId('shortcuts-help')).toBeDisplayed();
		await byTestId('shortcuts-close').click();
		await expect(byTestId('shortcuts-help')).not.toBeExisting();
	});
});
