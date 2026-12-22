import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, appReady, blur, byTestId, connectGitHub, dragTo, expectTextContent, fakeGitHub, queryAppDatabase, textsOf } from '../support';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromToday = (days: number) => {
	const d = new Date();
	return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
};
/** Monday is 0. */
const weekday = (new Date().getDay() + 6) % 7;
const MONDAY = fromToday(-weekday);
/** A day of this week that is not today, and its number key. */
const OTHER_KEY = weekday === 2 ? 4 : 3;
const OTHER_DAY = fromToday(OTHER_KEY - 1 - weekday);

/** The current sprint starts this Monday and lasts two weeks; the previous one ended on Sunday. */
const board: FakeProject = {
	...sprintBoard,
	fields: sprintBoard.fields.map((f) =>
		f.dataType === 'ITERATION'
			? { ...f, configuration: { iterations: [{ title: 'Sprint 12', startDate: MONDAY, duration: 14 }], completedIterations: [{ title: 'Sprint 11', startDate: fromToday(-weekday - 14), duration: 14 }] } }
			: f
	)
};
const issue = (number: number, title: string, sprint: string): FakeProjectItem => ({
	id: `PVTI_${number}`,
	content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { PVTSSF_status: 'opt_todo', PVTF_estimate: 2, PVTIF_sprint: sprint }
});

const cardsOn = (day: string) => browser.execute((d) => [...document.querySelectorAll(`[data-testid="week-card"][data-day="${d}"] [data-testid="week-card-title"]`)].map((e) => e.textContent ?? ''), day);
const waitCards = (day: string, titles: string[]) => browser.waitUntil(async () => JSON.stringify(await cardsOn(day)) === JSON.stringify(titles), { timeoutMsg: `${day || 'the unplanned list'} never had ${JSON.stringify(titles)}` });
const plannedDays = () => queryAppDatabase('SELECT plan_date FROM daily_plan_items ORDER BY plan_date').map((r) => r['plan_date']);
const focusCard = (title: string) =>
	browser.execute((wanted) => {
		const card = [...document.querySelectorAll<HTMLElement>('[data-testid="week-card"]')].find((c) => c.querySelector('[data-testid="week-card-title"]')?.textContent === wanted);
		card?.focus();
	}, title);
const focusedTitle = () => browser.execute(() => document.activeElement?.querySelector('[data-testid="week-card-title"]')?.textContent ?? null);

/**
 * Week screen: the daily plans of a week or a sprint side by side. Tasks are
 * dragged from the list to a day, moved between days with the keyboard, and
 * the sprint comes from the Project's iteration field.
 */
describe('Planning the week and the sprint', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_week', { login: 'octo-nexus', name: null });
		github.addProject(board);
		github.addItem('PVT_sprint', issue(1, 'Exportar informes', 'Sprint 12'));
		github.addItem('PVT_sprint', issue(2, 'Limpiar logs', 'Sprint 11'));
		await appReady();
		await connectGitHub('ghp_e2e_week');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
	});

	it('Alt+6 opens this week from Monday to Sunday, with today marked and the tasks without a day apart', async () => {
		await blur();
		await browser.keys([KEY.alt, '6']);
		await expect(byTestId('week-range')).toHaveAttribute('data-from', MONDAY);
		await waitCards('', ['Exportar informes', 'Limpiar logs']);
		const days = await browser.execute(() => [...document.querySelectorAll('[data-testid="week-day"]')].map((d) => [d.getAttribute('data-date'), d.getAttribute('data-today')]));
		expect(days).toHaveLength(7);
		expect(days.filter(([, today]) => today === 'true')).toEqual([[iso(new Date()), 'true']]);
	});

	it('dragging a task to a day plans it there and counts its estimate', async () => {
		await dragTo('[data-testid="week-unplanned"] [data-testid="week-card"]:first-child', `[data-testid="week-day"][data-date="${iso(new Date())}"]`);
		await waitCards(iso(new Date()), ['Exportar informes']);
		await waitCards('', ['Limpiar logs']);
		expect(plannedDays()).toEqual([iso(new Date())]);
		await expect(browser.$(`[data-testid="week-day"][data-date="${iso(new Date())}"] [data-testid="week-load"]`)).toHaveText('2h / 6h');
	});

	it('a number moves the focused task to that weekday, keeps the focus on it and Ctrl+Z brings it back', async () => {
		await focusCard('Exportar informes');
		await browser.keys(String(OTHER_KEY));
		await waitCards(OTHER_DAY, ['Exportar informes']);
		expect(await cardsOn(iso(new Date()))).toEqual([]);
		await browser.waitUntil(async () => (await focusedTitle()) === 'Exportar informes', { timeoutMsg: 'the moved card lost the focus' });
		await browser.keys([KEY.ctrl, 'z']);
		await waitCards(iso(new Date()), ['Exportar informes']);
		expect(plannedDays()).toEqual([iso(new Date())]);
	});

	it('Alt and an arrow move it to the next or previous day, and P takes it out', async () => {
		const offset = weekday === 6 ? -1 : 1;
		await focusCard('Exportar informes');
		await browser.keys([KEY.alt, offset === 1 ? KEY.arrowRight : KEY.arrowLeft]);
		await waitCards(fromToday(offset), ['Exportar informes']);
		await browser.waitUntil(async () => (await focusedTitle()) === 'Exportar informes');
		await browser.keys('p');
		await waitCards('', ['Exportar informes', 'Limpiar logs']);
		expect(plannedDays()).toEqual([]);
	});

	it('S shows the sprint with its two weeks and only its tasks; ← goes to the previous one', async () => {
		await blur();
		await browser.keys('s');
		await expectTextContent('week-title', 'Sprint 12');
		await browser.waitUntil(async () => (await textsOf('week-row')).length === 2, { timeoutMsg: 'the sprint did not show two weeks' });
		await waitCards('', ['Exportar informes']);
		await byTestId('week-only-sprint').click();
		await waitCards('', ['Exportar informes', 'Limpiar logs']);
		await byTestId('week-only-sprint').click();
		await expect(byTestId('week-next')).toBeDisabled();

		await blur();
		await browser.keys(KEY.arrowLeft);
		await expectTextContent('week-title', 'Sprint 11');
		await waitCards('', ['Limpiar logs']);
		await blur();
		await browser.keys('h');
		await expectTextContent('week-title', 'Sprint 12');
		await blur();
		await browser.keys('w');
		await expectTextContent('week-title', 'Semana');
	});
});
