import { browser, expect } from '@wdio/globals';
import type { FakeSearchItem } from '../../support/fake-github';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub } from '../support';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const review: FakeSearchItem = { type: 'PullRequest', id: 'PR_1230', number: 1230, title: 'Resumen de facturas por cliente', repository: 'acme/web', author: 'asantos', updatedAt: ago(14), reviewRequests: [{ login: 'octo-nexus' }] };
const mention: FakeSearchItem = {
	type: 'Issue',
	id: 'I_398',
	number: 398,
	title: 'Migrar cola de webhooks',
	repository: 'acme/api',
	author: 'marta-r',
	updatedAt: ago(5),
	lastComment: { author: 'jlopez', createdAt: ago(5) }
};
const assigned: FakeSearchItem = { type: 'Issue', id: 'I_1236', number: 1236, title: 'Error 500 al exportar en Safari', repository: 'acme/api', author: 'asantos', updatedAt: ago(120), assignedBy: 'asantos' };

const rowKeys = () => browser.execute(() => [...document.querySelectorAll('[data-testid="gh-row"]')].map((r) => r.getAttribute('data-key') ?? ''));
const text = async (testId: string) => String(await byTestId(testId).getProperty('textContent')).trim();

/**
 * Inbox de GitHub (rediseño 1.1): con el panel abierto la lista se estrecha
 * (filtros en iconos con contador, filas de dos líneas), filtro por repo, y
 * «Estás al día» con «Ver seguimiento» y «Ver pospuestos».
 */
describe('Inbox de GitHub: panel abierto, repos, al día y pospuestos', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_inbox_states', { login: 'octo-nexus', name: null });
		github.searches.push({ match: 'review-requested:@me', items: [review] }, { match: 'mentions:@me', items: [mention] }, { match: 'assignee:@me', items: [assigned] });
		// Un hilo que sigues y no sale en otro grupo: va a «Seguimiento».
		github.notifications.push({ id: '7001', reason: 'subscribed', unread: true, updatedAt: ago(30), subject: { title: 'Nodos GKE nuevos', type: 'Issue', repository: 'acme/infra', number: 77 } });
		await appReady();
		await connectGitHub('ghp_e2e_inbox_states');
		await blur();
		await browser.keys([KEY.alt, '4']);
		await browser.waitUntil(async () => (await rowKeys()).length === 4, { timeoutMsg: 'the GitHub inbox never loaded' });
	});

	it('con el panel abierto, los filtros pasan a iconos con contador y las filas a dos líneas de 52 px', async () => {
		expect(await text('gh-configure')).toBe('Configurar qué seguir');
		expect(await (await allByTestId('gh-row'))[0]!.getSize('height')).toBeGreaterThan(54);
		await blur();
		await browser.keys(KEY.enter);
		await expect(byTestId('gh-drawer')).toBeDisplayed();
		await browser.waitUntil(async () => browser.execute(() => document.querySelector('[data-testid="gh-row"]')?.getAttribute('data-narrow') === 'true'), { timeoutMsg: 'the rows never narrowed' });
		expect(await (await allByTestId('gh-row'))[0]!.getSize('height')).toBe(52);
		// Los filtros dejan el nombre en el tooltip y enseñan el icono y el número.
		expect(await text('gh-configure')).toBe('');
		const filters = await browser.execute(() => [...document.querySelectorAll('[data-testid="gh-filter"]')].map((f) => f.textContent?.trim() ?? ''));
		expect(filters).toEqual(['3', '0', '0', '1']);
		await expect(byTestId('gh-search')).not.toExist();
		await blur();
		await browser.keys('/');
		await expect(byTestId('gh-search')).toBeFocused();
		await blur();
		await browser.keys(KEY.escape);
		await expect(byTestId('gh-drawer')).not.toExist();
		expect(await text('gh-configure')).toBe('Configurar qué seguir');
		await expect(byTestId('gh-search')).toBeDisplayed();
	});

	it('el filtro por repositorio deja solo ese repo, con su contador, y «Todos» lo quita', async () => {
		await byTestId('gh-repo').click();
		await expect(byTestId('gh-repo-menu')).toBeDisplayed();
		const options = await browser.execute(() => [...document.querySelectorAll('[data-testid="gh-repo-option"]')].map((o) => o.getAttribute('data-repo') ?? ''));
		expect(options).toEqual(['', 'acme/api', 'acme/infra', 'acme/web']);
		await browser.$('[data-testid="gh-repo-option"][data-repo="acme/api"]').click();
		await browser.waitUntil(async () => (await rowKeys()).every((k) => k.startsWith('acme/api#')), { timeoutMsg: 'the repo filter did not apply' });
		expect(await rowKeys()).toHaveLength(2);
		expect(await text('gh-repo')).toBe('Repo: acme/api');
		expect(new URL(await browser.getUrl()).searchParams.get('repo')).toBe('acme/api');
		await byTestId('gh-repo').click();
		await browser.$('[data-testid="gh-repo-option"][data-repo=""]').click();
		await browser.waitUntil(async () => (await rowKeys()).length === 4, { timeoutMsg: '«Todos» did not clear the filter' });
	});

	it('sin nada que pida acción, «Estás al día» deja ver el seguimiento y los pospuestos, y un pospuesto vuelve', async () => {
		// Se pospone el primero (2: mañana, o el lunes si es viernes) y se marcan como hechos los otros dos que piden acción.
		const snoozed = (await rowKeys())[0]!;
		await blur();
		await browser.keys('s');
		await expect(byTestId('gh-snooze-menu')).toBeDisplayed();
		await browser.keys('2');
		await browser.waitUntil(async () => !(await rowKeys()).includes(snoozed), { timeoutMsg: 'the item was not snoozed' });
		for (const left of [2, 1]) {
			await blur();
			await browser.keys('e');
			await browser.waitUntil(async () => (await rowKeys()).filter((k) => !k.startsWith('acme/infra')).length === left - 1, { timeoutMsg: 'e did not mark it as done' });
		}
		await expect(byTestId('gh-empty')).toBeDisplayed();
		await expect(byTestId('gh-see-following')).toHaveText(expect.stringContaining('1'));
		await expect(byTestId('gh-snoozed-note')).toHaveText(expect.stringMatching(/1 pospuesto vuelve .+ a las 09:00/));

		await byTestId('gh-see-following').click();
		await browser.waitUntil(async () => JSON.stringify(await rowKeys()) === JSON.stringify(['acme/infra#77']), { timeoutMsg: '«Ver seguimiento» did not show the followed thread' });
		await blur();
		await browser.keys('4');
		await expect(byTestId('gh-empty')).toBeDisplayed();

		await byTestId('gh-see-snoozed').click();
		await expect(byTestId('gh-snoozed-row')).toHaveAttribute('data-key', snoozed);
		await expect(byTestId('gh-snoozed-until')).toHaveText(expect.stringMatching(/^Vuelve .+ a las 09:00$/));
		await byTestId('gh-unsnooze').click();
		await expect(byTestId('gh-snoozed-empty')).toBeDisplayed();
		await byTestId('gh-snoozed-back').click();
		await browser.waitUntil(async () => (await rowKeys()).includes(snoozed), { timeoutMsg: 'the unsnoozed item did not come back' });
		await expect(byTestId('gh-empty')).not.toExist();
	});
});
