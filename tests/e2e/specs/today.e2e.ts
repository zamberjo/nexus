import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, dragTo, blur, byTestId, commitInput, estimateWith, expectTextContent, logOnRow, reloadApp, textsOf, appReady } from '../support';

/** Crea una tarea local desde Pendientes y le pone estimación (minutos, o nada si es ''). */
async function createTask(title: string, estimate: string): Promise<void> {
	const before = (await allByTestId('task-row')).length;
	await byTestId('task-new-title').setValue(title);
	await browser.keys(KEY.enter);
	await expect(allByTestId('task-row')).toBeElementsArrayOfSize(before + 1);
	if (estimate === '') return;
	await estimateWith('task-estimate', Number(estimate), (await allByTestId('task-row'))[before]!);
}

/** Planificado, capacidad (horas, en su campo) y restante de la tarjeta de capacidad. */
/** Capacidad del día; `remaining` es el chip «Caben X más» (`null`: no hay chip, plan vacío o con exceso). */
async function expectCapacity(expected: { planned: string; capacity: string; remaining: string | null }): Promise<void> {
	await expect(byTestId('capacity-planned')).toHaveText(expected.planned);
	await expect(byTestId('capacity-input')).toHaveValue(expected.capacity);
	if (expected.remaining === null) await expect(byTestId('capacity-remaining')).not.toBeExisting();
	else await expect(byTestId('capacity-remaining')).toHaveText(`Caben ${expected.remaining} más`);
}

/** Títulos de las tareas del plan, en orden. */
const planTitles = () =>
	browser.$$('[data-testid="plan-row"] [data-testid="task-title"]').map(async (e) => String(await e.getProperty('textContent')).trim());

/** Fila del plan en la posición `index`. */
const planRow = async (index: number) => (await allByTestId('plan-row'))[index]!;

/**
 * Vista Hoy de punta a punta: crear tareas, proponer y aceptar un plan con la
 * capacidad del día, reordenarlo, el cronómetro con teclado y la persistencia.
 */
describe('Vista Hoy', () => {
	it('un día vacío muestra la capacidad entera y nada planificado', async () => {
		await appReady();
		await expect(byTestId('plan-empty')).toBeDisplayed();
		await expect(byTestId('pending-empty')).toBeDisplayed();
		await expectCapacity({ planned: '0m', capacity: '6', remaining: null });
	});

	it('las tareas nuevas aparecen en Pendientes', async () => {
		await createTask('Escribir informe', '120');
		await createTask('Revisar PRs', '180');
		await createTask('Llamar a soporte', '');
		expect(await textsOf('task-title')).toEqual(['Escribir informe', 'Revisar PRs', 'Llamar a soporte']);
	});

	it('proponer plan elige las estimadas que caben y aceptarlo las planifica', async () => {
		await byTestId('plan-propose').click();
		await expect(byTestId('plan-proposal')).toBeDisplayed();
		expect(await textsOf('proposal-item')).toEqual(['Escribir informe 2h', 'Revisar PRs 3h']);
		expect(await textsOf('proposal-skipped')).toEqual(['Llamar a soporte · sin estimar']);
		await byTestId('plan-accept').click();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(2);
		await expectCapacity({ planned: '5h', capacity: '6', remaining: '1h' });
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-title')).toEqual(['Escribir informe', 'Revisar PRs', 'Llamar a soporte']);
	});

	it('el plan se reordena y la capacidad avisa de la sobrecarga', async () => {
		// Sin flechas en la fila: se reordena arrastrando (o con Alt+↓ sobre la seleccionada).
		await dragTo('[data-testid="plan-row"]:nth-child(1)', '[data-testid="plan-row"]:nth-child(2)');
		await browser.waitUntil(async () => (await planTitles())[0] === 'Revisar PRs', { timeoutMsg: 'dragging did not reorder the plan' });
		await commitInput('capacity-input', '4');
		await expectCapacity({ planned: '5h', capacity: '4', remaining: null });
		await expect(byTestId('capacity-mark')).toBeExisting();
		await expect(byTestId('capacity-overload')).toHaveText('1h de más');
		await expect(byTestId('capacity-bar')).toHaveAttribute('data-overloaded', 'true');
	});

	it('imputar tiempo a una tarea del plan suma en su fila y en «Imputado hoy»', async () => {
		await expect(byTestId('capacity-tracked')).toHaveText('0m');
		await logOnRow(await planRow(1), 30);
		await expect(byTestId('capacity-tracked')).toHaveText('30m');
		await browser.waitUntil(async () => String(await (await planRow(1)).$('[data-testid="task-tracked-day"]').getProperty('textContent')).trim() === '30m');
		await expect(byTestId('home-error')).not.toBeExisting();
	});

	it('con el teclado: j selecciona, Ctrl+Enter cronometra, Ctrl+. pausa y reanuda', async () => {
		await blur();
		await browser.keys('j');
		await expect(await planRow(0)).toHaveAttribute('data-selected', 'true');
		await browser.keys([KEY.ctrl, KEY.enter]);
		await expectTextContent('timer-task', 'Revisar PRs');
		await expect((await planRow(0)).$('[data-testid="task-timer-stop"]')).toBeDisplayed();

		await blur();
		await browser.keys([KEY.ctrl, '.']);
		await expect(byTestId('timer-resume')).toBeDisplayed();
		await browser.keys([KEY.ctrl, '.']);
		await expectTextContent('timer-task', 'Revisar PRs');
		await byTestId('timer-pause').click();
		await expect(byTestId('timer-resume')).toBeDisplayed();
	});

	it('x completa la tarea seleccionada y p la saca del día', async () => {
		await blur();
		await browser.keys('x');
		await expect((await planRow(0)).$('[data-testid="task-complete"]')).toBeSelected();
		await browser.keys('j');
		await expect(await planRow(1)).toHaveAttribute('data-selected', 'true');
		await browser.keys('p');
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-title')).toEqual(['Revisar PRs', 'Escribir informe', 'Llamar a soporte']);
	});

	it('otro día tiene su propio plan; volver a hoy lo recupera, también tras recargar', async () => {
		await byTestId('day-next').click();
		await expect(byTestId('plan-empty')).toBeDisplayed();
		await browser.waitUntil(async () => !String(await byTestId('db-status').getProperty('textContent')).startsWith('hoy '));
		await byTestId('day-today').click();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);

		await reloadApp();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await planTitles()).toEqual(['Revisar PRs']);
		await expectCapacity({ planned: '3h', capacity: '4', remaining: '1h' });
		await expect(byTestId('capacity-overload')).not.toBeExisting();
	});

	it('la fila enseña ocho cosas fijas; rejilla y acciones solo en hover o seleccionada, sin mover nada', async () => {
		await expect(byTestId('plan-columns')).toHaveText(expect.stringContaining('Estimado'));
		const row = await planRow(0);
		await byTestId('day-title').moveTo();
		const hidden = () =>
			browser.execute(() => getComputedStyle(document.querySelector('[data-testid="plan-row"] [data-testid="task-actions"]')!).visibility);
		await browser.waitUntil(async () => (await hidden()) === 'hidden', { timeoutMsg: 'the row actions are visible at rest' });
		const before = await row.$('[data-testid="task-estimate"]').getLocation();
		await row.moveTo();
		await browser.waitUntil(async () => (await hidden()) === 'visible', { timeoutMsg: 'hovering did not show the row actions' });
		expect(await row.$('[data-testid="task-estimate"]').getLocation()).toEqual(before);
		await expect(row.$('[data-testid="plan-up"]')).not.toBeExisting();
	});

	it('I abre «Imputar» en la seleccionada y 2 imputa 30 min', async () => {
		await byTestId('day-title').moveTo();
		await blur();
		await browser.keys('j');
		await expect(await planRow(0)).toHaveAttribute('data-selected', 'true');
		await browser.keys('i');
		await expect(byTestId('task-log-menu')).toBeDisplayed();
		await browser.keys('2');
		await expect(byTestId('task-log-menu')).not.toBeExisting();
		await browser.waitUntil(async () => String(await (await planRow(0)).$('[data-testid="task-tracked-day"]').getProperty('textContent')).trim() !== '—', {
			timeoutMsg: 'the 30 minutes were not logged'
		});
	});

	it('↵ abre el detalle de la seleccionada; ← y → cambian de día', async () => {
		await blur();
		await browser.keys(KEY.enter);
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Revisar PRs');
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
		await blur();
		await browser.keys(KEY.arrowRight);
		await expect(byTestId('plan-empty')).toBeDisplayed();
		await expect(byTestId('plan-empty')).toHaveText(expect.stringContaining('Tu día aún no tiene plan'));
		await blur();
		await browser.keys(KEY.arrowLeft);
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
	});
});
