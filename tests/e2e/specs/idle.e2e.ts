import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, commitInput, expectTextContent, openSettings, setSystemIdle, textsOf, clickRowAction } from '../support';

/** Simula que el usuario se fue `ms` y ha vuelto: la app pregunta cada 2 s al sistema. */
async function awayAndBack(ms: number): Promise<void> {
	setSystemIdle(ms);
	await browser.pause(3_000);
	setSystemIdle(0);
	await expect(byTestId('idle-prompt')).toBeDisplayed({ wait: 10_000 });
}

async function rowOf(title: string) {
	for (const row of await browser.$$('[data-testid="task-row"], [data-testid="plan-row"]')) {
		if (String(await row.$('[data-testid="task-title"]').getProperty('textContent')).trim() === title) return row;
	}
	throw new Error(`no row ${title}`);
}

/**
 * Al volver tras un rato sin ratón ni teclado, la app pregunta qué se hacía:
 * imputarlo a una tarea, un descanso (que se descuenta del cronómetro) o
 * seguir con lo que estaba en marcha.
 */
describe('Rato sin actividad', () => {
	before(async () => {
		await appReady();
		for (const title of ['Informe', 'Reunión de equipo']) {
			await byTestId('task-new-title').setValue(title);
			await browser.keys(KEY.enter);
		}
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		await clickRowAction('task-plan', await rowOf('Reunión de equipo'));
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
	});

	it('viene activado a los 10 minutos y se puede cambiar en Ajustes', async () => {
		await openSettings('preferencias');
		await expect(byTestId('pref-idle-enabled')).toBeSelected();
		await expect(byTestId('pref-idle-minutes')).toHaveValue('10');
		await expect(byTestId('pref-idle-unavailable')).not.toBeExisting();
		await commitInput('pref-idle-minutes', '1');
		await browser.waitUntil(async () => (await byTestId('pref-idle-minutes').getValue()) === '1');
		await byTestId('nav-home').click();
		await appReady();
	});

	it('menos tiempo que el umbral no pregunta', async () => {
		setSystemIdle(30_000);
		await browser.pause(3_000);
		setSystemIdle(0);
		await browser.pause(3_000);
		await expect(byTestId('idle-prompt')).not.toBeExisting();
	});

	it('sin cronómetro, el rato se imputa a la tarea elegida', async () => {
		await awayAndBack(5 * 60_000);
		await expect(byTestId('idle-minutes')).toHaveText('5m');
		await expect(byTestId('idle-keep')).not.toBeExisting();
		expect(await textsOf('idle-task-title')).toEqual(['Reunión de equipo']);
		await byTestId('idle-search').setValue('informe');
		await browser.waitUntil(async () => JSON.stringify(await textsOf('idle-task-title')) === '["Informe"]');
		await byTestId('idle-search').setValue('reunión');
		await browser.waitUntil(async () => JSON.stringify(await textsOf('idle-task-title')) === '["Reunión de equipo"]');
		await byTestId('idle-task').click();
		await expect(byTestId('idle-prompt')).not.toBeExisting();

		await (await rowOf('Reunión de equipo')).$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-tracked')).toHaveText('5m');
		expect(await textsOf('entry-duration')).toEqual(['5m']);
		await byTestId('drawer-close').click();
	});

	it('con el cronómetro en marcha, un descanso se descuenta: el bloque se corta y vuelve a empezar', async function () {
		this.timeout(120_000);
		await (await rowOf('Informe')).$('[data-testid="task-timer-start"]').click();
		await expectTextContent('timer-task', 'Informe');
		// El rato inactivo tiene que empezar después de arrancar el cronómetro: un minuto real.
		await browser.pause(62_000);
		await awayAndBack(61_000);
		await expect(byTestId('idle-keep')).toHaveText(expect.stringContaining('Informe'));
		await byTestId('idle-break').click();
		await expect(byTestId('idle-prompt')).not.toBeExisting();

		await expectTextContent('timer-task', 'Informe');
		await (await rowOf('Informe')).$('[data-testid="task-title"]').click();
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
		const ranges = await textsOf('entry-range');
		expect(ranges.filter((r) => r.includes('en marcha'))).toHaveLength(1);
		// Lo cronometrado antes de irse es solo el segundo largo que va de arrancar a quedarse quieto.
		await expect(byTestId('detail-tracked')).toHaveText('0m');
		await byTestId('drawer-close').click();
	});

	it('«seguía con la tarea» (o Esc) deja el cronómetro como estaba', async () => {
		await awayAndBack(61_000);
		await browser.keys(KEY.escape);
		await expect(byTestId('idle-prompt')).not.toBeExisting();
		await expectTextContent('timer-task', 'Informe');
		await (await rowOf('Informe')).$('[data-testid="task-title"]').click();
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
		await byTestId('drawer-close').click();
	});
});
