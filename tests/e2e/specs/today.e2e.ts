import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, blur, byTestId, commitInput, expectTextContent, reloadApp, textsOf, appReady } from '../support';

/** Crea una tarea local desde Pendientes y le pone estimación (minutos, o nada si es ''). */
async function createTask(title: string, estimate: string): Promise<void> {
	const before = (await allByTestId('task-row')).length;
	await byTestId('task-new-title').setValue(title);
	await browser.keys(KEY.enter);
	await expect(allByTestId('task-row')).toBeElementsArrayOfSize(before + 1);
	if (estimate === '') return;
	await commitInput('task-estimate', estimate, (await allByTestId('task-row'))[before]!);
	await browser.waitUntil(async () => {
		const row = (await allByTestId('task-row'))[before]!;
		return (await row.$('[data-testid="task-estimate"]').getValue()) === estimate;
	});
}

/** Planificado, capacidad (horas, en su campo) y restante de la tarjeta de capacidad. */
async function expectCapacity(expected: { planned: string; capacity: string; remaining: string }): Promise<void> {
	await expect(byTestId('capacity-planned')).toHaveText(expected.planned);
	await expect(byTestId('capacity-input')).toHaveValue(expected.capacity);
	await expect(byTestId('capacity-remaining')).toHaveText(expected.remaining);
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
		await expectCapacity({ planned: '0m', capacity: '6', remaining: '6h' });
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
		await (await planRow(0)).$('[data-testid="plan-down"]').click();
		await browser.waitUntil(async () => (await planTitles())[0] === 'Revisar PRs');
		await commitInput('capacity-input', '4');
		await expectCapacity({ planned: '5h', capacity: '4', remaining: '0m' });
		await expect(byTestId('capacity-overload')).toHaveText('1h de más');
		await expect(byTestId('capacity-bar')).toHaveAttribute('data-overloaded', 'true');
	});

	it('imputar tiempo a una tarea del plan suma en su fila y en «Imputado hoy»', async () => {
		await expect(byTestId('capacity-tracked')).toHaveText('0m');
		const row = await planRow(1);
		await row.$('[data-testid="task-log-minutes"]').setValue('30');
		await row.$('[data-testid="task-log"]').click();
		await expect(byTestId('capacity-tracked')).toHaveText('30m');
		await browser.waitUntil(async () => String(await (await planRow(1)).$('[data-testid="task-tracked"]').getProperty('textContent')).replace(/\s+/g, ' ').trim() === '30m/ 30m');
		await expect(byTestId('home-error')).not.toBeExisting();
	});

	it('con el teclado: j selecciona, Enter cronometra, Ctrl+. pausa y reanuda', async () => {
		await blur();
		await browser.keys('j');
		await expect(await planRow(0)).toHaveAttribute('data-selected', 'true');
		await browser.keys(KEY.enter);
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
});
