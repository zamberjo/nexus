import { browser, expect } from '@wdio/globals';
import { KEY, allByTestId, appReady, byTestId, textsOf, openTimeLog } from '../support';

/** `YYYY-MM-DD` local desplazado `days` días desde hoy. */
function localDate(days: number): string {
	const d = new Date();
	d.setDate(d.getDate() + days);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Día 15 del mes anterior, como lo enseña la lista de bloques («15 oct»). */
function fifteenthOfLastMonth(): { iso: string; label: string } {
	const now = new Date();
	const d = new Date(now.getFullYear(), now.getMonth() - 1, 15);
	const pad = (n: number) => String(n).padStart(2, '0');
	return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-15`, label: d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) };
}

/**
 * Bloques de tiempo en días anteriores y horas tecleadas a mano: el día se
 * elige con ‹ › o con el calendario, y las horas aceptan `930` o `9:30`.
 */
describe('Bloques de tiempo de otros días', () => {
	before(async () => {
		await appReady();
		await byTestId('task-new-title').setValue('Informe mensual');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(1);
		await byTestId('task-title').click();
		await expect(byTestId('drawer')).toBeDisplayed();
	});

	it('el formulario empieza en hoy y ‹ lo lleva a ayer', async () => {
		await openTimeLog();
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', localDate(0));
		await expect(byTestId('entry-new-date-toggle')).toHaveText('Hoy');
		await byTestId('entry-new-date-prev').click();
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', localDate(-1));
		await expect(byTestId('entry-new-date-toggle')).toHaveText('Ayer');
	});

	it('las horas se teclean como 930 y se ven como 09:30, con la duración al lado', async () => {
		await byTestId('entry-new-start').setValue('930');
		await byTestId('entry-new-end').setValue('1145');
		await expect(byTestId('entry-new-preview')).toHaveText('2h 15m');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('2h 15m');
		expect(await textsOf('entry-range')).toEqual(['Ayer 09:30 – 11:45']);
		// Tras añadir, el formulario se queda en el mismo día para seguir apuntando.
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', localDate(-1));
	});

	it('el calendario permite elegir un día del mes pasado', async () => {
		const day = fifteenthOfLastMonth();
		await byTestId('entry-new-date-toggle').click();
		await expect(byTestId('entry-new-date-calendar')).toBeDisplayed();
		// El calendario abre en el mes del día elegido (ayer): si ayer ya era el mes pasado, no hay que retroceder.
		if (localDate(-1).slice(0, 7) !== day.iso.slice(0, 7)) await byTestId('entry-new-date-prev-month').click();
		await browser.$(`[data-testid="entry-new-date-day"][data-date="${day.iso}"]`).click();
		await expect(byTestId('entry-new-date-calendar')).not.toBeExisting();
		await expect(byTestId('entry-new-date')).toHaveAttribute('data-value', day.iso);
		await byTestId('entry-new-start').setValue('16');
		await byTestId('entry-new-end').setValue('17:30');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-tracked')).toHaveText('3h 45m');
		expect(await textsOf('entry-range')).toEqual(['Ayer 09:30 – 11:45', `${day.label} 16:00 – 17:30`]);
	});

	it('corregir un bloque deja cambiar las horas y el día', async () => {
		await (await allByTestId('time-entry'))[0]!.$('[data-testid="entry-edit"]').click();
		await expect(byTestId('entry-start')).toHaveValue('09:30');
		await expect(byTestId('entry-date')).toHaveAttribute('data-value', localDate(-1));
		await byTestId('entry-start').setValue('8');
		await byTestId('entry-date-prev').click();
		await expect(byTestId('entry-preview')).toHaveText('3h 45m');
		await byTestId('entry-save').click();
		await expect(byTestId('detail-tracked')).toHaveText('5h 15m');
		expect((await textsOf('entry-range'))[0]).toMatch(/ 08:00 – 11:45$/);
		expect((await textsOf('entry-range'))[0]).not.toMatch(/^Ayer/);
	});

	it('una hora imposible se rechaza con un aviso', async () => {
		await byTestId('entry-new-start').setValue('25:00');
		await byTestId('entry-new-end').setValue('26:00');
		await byTestId('entry-new-add').click();
		await expect(byTestId('detail-error')).toHaveText(expect.stringContaining('hora de inicio y de fin'));
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(2);
	});
});
