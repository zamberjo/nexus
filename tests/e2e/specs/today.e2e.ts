import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, blur, byTestId, commitInput, expectTextContent, reloadApp, textsOf } from '../support';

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
		await expect(byTestId('db-status')).toHaveText(expect.stringContaining('hoy '));
		await expect(byTestId('plan-empty')).toBeDisplayed();
		await expect(byTestId('pending-empty')).toBeDisplayed();
		await expect(byTestId('capacity-text')).toHaveText('0m planificadas de 6h · quedan 6h');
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
		await expect(byTestId('capacity-text')).toHaveText('5h planificadas de 6h · quedan 1h');
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		expect(await textsOf('task-title')).toEqual(['Escribir informe', 'Revisar PRs', 'Llamar a soporte']);
	});

	it('el plan se reordena y la capacidad avisa de la sobrecarga', async () => {
		await (await planRow(0)).$('[data-testid="plan-down"]').click();
		await browser.waitUntil(async () => (await planTitles())[0] === 'Revisar PRs');
		await commitInput('capacity-input', '4');
		await expect(byTestId('capacity-text')).toHaveText('5h planificadas de 4h · 1h de más');
		await expect(byTestId('capacity-bar')).toHaveElementClass('bg-red-500');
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
		await expect(byTestId('db-status')).not.toHaveText(expect.stringContaining('hoy '));
		await byTestId('day-today').click();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);

		await reloadApp();
		await expect(allByTestId('plan-row')).toBeElementsArrayOfSize(1);
		expect(await planTitles()).toEqual(['Revisar PRs']);
		await expect(byTestId('capacity-text')).toHaveText('3h planificadas de 4h · quedan 1h');
	});
});
