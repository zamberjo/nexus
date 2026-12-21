import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, expectTextContent, queryAppDatabase, trayMenu, openSettings } from '../support';

const running = () => queryAppDatabase('SELECT id FROM time_entries WHERE ended_at IS NULL AND deleted_at IS NULL');
/** The app no longer answers WebDriver: it has quit. */
const appGone = async () => {
	try {
		await browser.getTitle();
		return false;
	} catch {
		return true;
	}
};

/** With «Parar el cronómetro al salir» off, time keeps counting with the app closed. */
describe('Quitting without stopping the timer', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Guardia');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
	});

	it('the preference is turned off in Settings and remembered', async () => {
		await openSettings('preferencias');
		await byTestId('pref-stop-on-close').click();
		await expect(byTestId('pref-stop-on-close')).not.toBeSelected();
		await browser.refresh();
		await expect(byTestId('pref-stop-on-close')).not.toBeSelected();
		await byTestId('nav-home').click();
		await appReady();
	});

	it('after quitting from the tray, the block is still running', async () => {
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
