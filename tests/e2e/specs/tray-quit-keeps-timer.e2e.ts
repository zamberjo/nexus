import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, expectTextContent, queryAppDatabase, trayMenu, openSettings } from '../support';

const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');
/** La app ya no responde a WebDriver: ha salido. */
const appGone = async () => {
	try {
		await browser.getTitle();
		return false;
	} catch {
		return true;
	}
};

/** Con «Parar el cronómetro al salir» desactivado, el tiempo sigue contando con la app cerrada. */
describe('Salir sin parar el cronómetro', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Guardia');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('la preferencia se desactiva en Ajustes y se recuerda', async () => {
		await openSettings('preferencias');
		await byTestId('pref-stop-on-close').click();
		await expect(byTestId('pref-stop-on-close')).not.toBeSelected();
		await browser.refresh();
		await expect(byTestId('pref-stop-on-close')).not.toBeSelected();
		await byTestId('nav-home').click();
		await appReady();
	});

	it('al salir desde la bandeja, el bloque sigue en marcha', async () => {
		await byTestId('task-timer-start').click();
		await expectTextContent('timer-task', 'Guardia');
		await trayMenu('quit');
		let gone = false;
		const deadline = Date.now() + 15_000;
		while (!gone && Date.now() < deadline) gone = await appGone();
		expect(gone).toBe(true);
		expect(running()).toHaveLength(1);
	});
});
