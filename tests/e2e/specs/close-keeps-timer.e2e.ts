import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, closeAppWindow, expectTextContent, queryAppDatabase } from '../support';

const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');
/** La ventana ya no responde a WebDriver: Tauri la destruye después de atender el aviso de cierre. */
const windowGone = async () => {
	try {
		await browser.getTitle();
		return false;
	} catch {
		return true;
	}
};

/** Con «Parar el cronómetro al cerrar» desactivado, el tiempo sigue contando con la app cerrada. */
describe('Cerrar la app sin parar el cronómetro', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Guardia');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('la preferencia se desactiva en Ajustes y se recuerda', async () => {
		await byTestId('nav-settings').click();
		await byTestId('pref-stop-on-close').click();
		await expect(byTestId('pref-stop-on-close')).not.toBeSelected();
		await browser.refresh();
		await expect(byTestId('pref-stop-on-close')).not.toBeSelected();
		await byTestId('nav-home').click();
		await appReady();
	});

	it('al cerrar la ventana, el bloque sigue en marcha', async () => {
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Guardia');
		await closeAppWindow();
		let gone = false;
		const deadline = Date.now() + 10_000;
		while (!gone && Date.now() < deadline) gone = await windowGone();
		expect(gone).toBe(true);
		expect(running()).toHaveLength(1);
	});
});
