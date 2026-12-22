import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, reloadApp, textsOf } from '../support';

const board: FakeProject = {
	id: 'PVT_layout',
	number: 9,
	title: 'Plataforma',
	owner: { login: 'acme', type: 'Organization' },
	fields: [
		{ id: 'F_status', name: 'Status', dataType: 'SINGLE_SELECT', options: [{ id: 'todo', name: 'Todo' }, { id: 'done', name: 'Done' }] },
		{ id: 'F_estimate', name: 'Estimate', dataType: 'NUMBER' },
		{ id: 'F_spent', name: 'Spent', dataType: 'NUMBER' },
		{ id: 'F_sprint', name: 'Sprint', dataType: 'ITERATION' },
		{ id: 'F_domains', name: 'Domains', dataType: 'SINGLE_SELECT', options: [{ id: 'be', name: 'Backend' }, { id: 'fe', name: 'Frontend' }] }
	]
};

const item: FakeProjectItem = {
	id: 'PVTI_42',
	content: {
		type: 'Issue',
		id: 'I_42',
		number: 42,
		title: 'Migrar usuarios',
		repository: 'acme/api',
		assignees: ['octo-nexus'],
		// Long on purpose: the detail needs to scroll and «Completar» must stay in view.
		bodyHtml: '<p>Hay que <strong>migrar</strong> la tabla.</p>' + Array.from({ length: 40 }, (_, i) => `<p>Paso ${i + 1} de la migración.</p>`).join(''),
		body: 'Hay que **migrar** la tabla.',
		thread: [{ author: 'marta-r', createdAt: '2026-12-01T10:00:00Z', bodyHtml: '<p>¿Lo hacemos <em>hoy</em>?</p>', body: '¿Lo hacemos _hoy_?' }]
	},
	values: { F_status: 'todo', F_estimate: 1, F_spent: 2.5, F_sprint: 'Sprint 12', F_domains: 'be' }
};

const top = async (testId: string) => (await byTestId(testId).getLocation()).y;
const left = async (testId: string) => (await byTestId(testId).getLocation()).x;
/**
 * What the system clipboard holds: pasted with a real Ctrl+V into a temporary
 * field (the webview doesn't let scripts read it without a user gesture).
 */
async function readClipboard(): Promise<string> {
	await browser.execute(() => {
		const area = document.createElement('textarea');
		area.dataset['testid'] = 'paste-probe';
		area.style.position = 'fixed';
		area.style.top = '0';
		area.style.left = '0';
		document.body.append(area);
	});
	await byTestId('paste-probe').click();
	await browser.keys([KEY.ctrl, 'v']);
	const pasted = await browser.execute(() => {
		const area = document.querySelector<HTMLTextAreaElement>('[data-testid="paste-probe"]')!;
		const value = area.value;
		area.remove();
		return value;
	});
	return pasted;
}
const background = (testId: string) =>
	browser.execute((id) => getComputedStyle(document.querySelector(`[data-testid="${id}"]`)!).backgroundColor, testId);
const cssColor = (token: string) =>
	browser.execute((name) => {
		const probe = document.createElement('span');
		probe.style.backgroundColor = `var(${name})`;
		document.body.append(probe);
		const color = getComputedStyle(probe).backgroundColor;
		probe.remove();
		return color;
	}, token);

/**
 * Task detail: the id in large type, properties in a grid with their label
 * (Project fields such as Sprint, Domains or Spent included), the description
 * before the time, time logging collapsed, copying the markdown and
 * «Completar» always in view at the bottom right.
 */
describe('Task detail: header, order and actions', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_layout', { login: 'octo-nexus', name: null });
		github.addProject(board);
		github.addItem('PVT_layout', item);
		await appReady();
		await connectGitHub('ghp_e2e_layout');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_layout');
		await expect(byTestId('field-status')).toHaveValue('F_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-title').click();
		await expect(byTestId('detail-title')).toHaveText('Migrar usuarios');
	});

	it('the issue id shows large, above the title', async () => {
		await expect(byTestId('detail-issue')).toHaveText('acme/api#42');
		expect(parseFloat((await byTestId('detail-issue').getCSSProperty('font-size')).value as string)).toBeGreaterThanOrEqual(15);
		expect(await top('detail-issue')).toBeLessThan(await top('detail-title'));
	});

	it('properties sit in a grid with their label, and Spent, Sprint and Domains come from the Project', async () => {
		const labels = await browser.execute(() => [...document.querySelectorAll('[data-testid="detail-cell-label"]')].map((e) => e.textContent?.trim() ?? ''));
		expect(labels).toEqual(expect.arrayContaining(['Columna', 'Prioridad', 'Estimación', 'Fecha límite', 'Spent', 'Sprint', 'Domains', 'Asignada a']));
		expect(await textsOf('detail-field-value')).toEqual(['2.5', 'Sprint 12', 'Backend']);
		// Status and estimate already have their own cell: they aren't repeated as loose fields.
		expect(labels).not.toContain('Status');
		expect(labels).not.toContain('Estimate');
	});

	it('in the panel, the action bar is at the top and properties are in two columns', async () => {
		expect(await top('detail-action-bar')).toBeLessThan(await top('detail-props'));
		expect(await top('detail-cell-column')).toBe(await top('detail-cell-priority'));
		expect(await left('detail-cell-priority')).toBeGreaterThan(await left('detail-cell-column'));
	});

	it('the order is properties, description, time and comments; time logging is collapsed', async () => {
		await expect(byTestId('detail-description')).toBeDisplayed({ wait: 15_000 });
		// Positions are read in one go: the panel reflows when the description arrives.
		await expect(byTestId('detail-comments')).toBeDisplayed();
		const tops = await browser.execute(() =>
			['detail-props', 'detail-conversation', 'detail-time-hero', 'detail-comments'].map((id) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect().top)
		);
		expect([...tops].sort((a, b) => a - b)).toEqual(tops);
		await expect(byTestId('quick-log')).not.toBeExisting();
		await byTestId('detail-log-toggle').click();
		await expect(byTestId('quick-log')).toBeDisplayed();
		await expect(byTestId('entry-new-add')).toBeDisplayed();
		await byTestId('detail-log-toggle').click();
		await expect(byTestId('quick-log')).not.toBeExisting();
	});

	it('«Copiar markdown» copies the description and each comment exactly as written', async () => {
		await byTestId('detail-copy-description').click();
		await browser.waitUntil(async () => (await readClipboard()) === 'Hay que **migrar** la tabla.', { timeoutMsg: 'the description markdown was not copied' });
		expect(await textsOf('toast')).toContain('Markdown de la descripción copiado');
		await (await allByTestId('comment-copy'))[0]!.click();
		await browser.waitUntil(async () => (await readClipboard()) === '¿Lo hacemos _hoy_?', { timeoutMsg: 'the comment markdown was not copied' });
	});

	it('arrows, page keys and Home and End scroll the panel; C copies the description and T starts and stops the timer', async () => {
		const scrollTop = () => browser.execute(() => document.querySelector('[data-testid="detail-body"]')!.parentElement!.scrollTop);
		await blur();
		await browser.keys(KEY.end);
		await browser.waitUntil(async () => (await scrollTop()) > 200, { timeoutMsg: 'End did not scroll the panel' });
		const bottom = await scrollTop();
		await browser.keys(KEY.arrowUp);
		await browser.waitUntil(async () => (await scrollTop()) === bottom - 64, { timeoutMsg: 'the up arrow did not scroll the panel' });
		await browser.keys(KEY.home);
		await browser.waitUntil(async () => (await scrollTop()) === 0, { timeoutMsg: 'Home did not go back to the top' });
		await browser.keys(KEY.pageDown);
		await browser.waitUntil(async () => (await scrollTop()) > 64, { timeoutMsg: 'Page Down did not scroll the panel' });
		await browser.keys(KEY.home);
		// The list under the panel keeps its place: the keys belong to the detail.
		await expect(byTestId('detail-title')).toHaveText('Migrar usuarios');

		await blur();
		await browser.keys('c');
		await browser.waitUntil(async () => (await readClipboard()) === 'Hay que **migrar** la tabla.', { timeoutMsg: 'C did not copy the description' });

		await blur();
		await browser.keys('t');
		await expect(byTestId('detail-timer')).toHaveAttribute('data-running', 'true');
		await browser.keys('t');
		await expect(byTestId('detail-timer')).toHaveAttribute('data-running', 'false');
		await (await allByTestId('time-entry'))[0]!.$('[data-testid="entry-delete"]').click();
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(0);
	});

	it('a long description is clipped in the panel until «Mostrar todo»', async () => {
		const height = async () => (await byTestId('detail-description').getSize()).height;
		await expect(byTestId('detail-description-more')).toHaveText('Mostrar todo');
		const visible = await browser.execute(() => document.querySelector('[data-testid="detail-description"]')!.parentElement!.getBoundingClientRect().height);
		expect(visible).toBeLessThanOrEqual(260);
		await byTestId('detail-description-more').click();
		await expect(byTestId('detail-description-more')).toHaveText('Mostrar menos');
		expect(await height()).toBeGreaterThan(400);
		await byTestId('detail-description-more').click();
	});

	it('+15m logs with one click, and the I, P and X shortcuts log manually, plan and complete', async () => {
		await browser.$('[data-testid="detail-quick"][data-minutes="15"]').waitForDisplayed();
		await browser.$('[data-testid="detail-quick"][data-minutes="15"]').click();
		await expect(byTestId('detail-tracked')).toHaveText('15m');
		await expect(allByTestId('time-entry')).toBeElementsArrayOfSize(1);
		await blur();
		await browser.keys(['i']);
		await expect(byTestId('quick-log')).toBeDisplayed();
		await blur();
		await browser.keys(['i']);
		await expect(byTestId('quick-log')).not.toBeExisting();
		await browser.keys(['p']);
		await browser.waitUntil(async () => (await textsOf('toast')).some((t) => t.includes('en el plan de hoy')), { timeoutMsg: 'P did not plan the task' });
		await browser.keys(['x']);
		await expect(byTestId('detail-complete')).toHaveAttribute('data-completed', 'true');
		await browser.keys(['x']);
		await expect(byTestId('detail-complete')).toHaveAttribute('data-completed', 'false');
		await expect(byTestId('detail-edited')).toHaveText(expect.stringMatching(/^(Editada ahora mismo|Última edición hace \d+ min)$/));
	});

	it('comments on the issue from the detail with Ctrl+↵, without starting the timer', async () => {
		await byTestId('detail-comment-input').scrollIntoView({ block: 'center' });
		await byTestId('detail-comment-input').setValue('Lo miro hoy');
		await expect(byTestId('detail-comment-send')).toBeDisplayed();
		await browser.keys([KEY.ctrl, KEY.enter]);
		await browser.waitUntil(() => fakeGitHub().comments.some((c) => c.subjectId === 'I_42' && c.body === 'Lo miro hoy'), { timeoutMsg: 'the comment never reached GitHub' });
		await expect(byTestId('detail-comment-input')).toHaveValue('');
		await expect(byTestId('detail-timer')).toHaveAttribute('data-running', 'false');
	});

	it('full screen uses two columns: the main content on the left and a 320 px column', async () => {
		await blur();
		await browser.keys(['f']);
		await expect(byTestId('detail-body')).toHaveAttribute('data-layout', 'full');
		const side = await byTestId('detail-side').getSize();
		expect(side.width).toBeGreaterThanOrEqual(300);
		expect(side.width).toBeLessThanOrEqual(360);
		expect(await left('detail-side')).toBeGreaterThan(await left('detail-conversation'));
		expect(await top('detail-action-bar')).toBeLessThan(await top('detail-props'));
		await blur();
		await browser.keys(['f']);
		await expect(byTestId('detail-body')).toHaveAttribute('data-layout', 'drawer');
	});

	it('if sync fails, the detail says so and «Reintentar» tries again', async () => {
		fakeGitHub().rateLimitResetEpochSeconds = Math.floor(Date.now() / 1000) + 3600;
		await reloadApp();
		await expect(byTestId('detail-sync-error')).toBeDisplayed({ wait: 15_000 });
		await expect(byTestId('detail-sync-error')).toHaveText(expect.stringContaining('No se pudo actualizar #42 desde GitHub'));
		fakeGitHub().rateLimitResetEpochSeconds = null;
		await byTestId('detail-sync-retry').click();
		await expect(byTestId('detail-sync-error')).not.toBeExisting({ wait: 15_000 });
	});

	it('«Completar» is always in view at the bottom right, in green; once completed, «Reabrir» in red', async () => {
		await byTestId('detail-title').scrollIntoView({ block: 'start' });
		await expect(byTestId('detail-complete')).toBeDisplayedInViewport();
		const bar = await byTestId('detail-actions').getLocation();
		const drawer = await byTestId('drawer').getLocation();
		const drawerSize = await byTestId('drawer').getSize();
		const button = await byTestId('detail-complete').getLocation();
		const buttonSize = await byTestId('detail-complete').getSize();
		expect(button.x + buttonSize.width).toBeGreaterThan(drawer.x + drawerSize.width - 40);
		expect(bar.y).toBeGreaterThan(drawer.y + drawerSize.height / 2);
		await expect(byTestId('detail-complete')).toHaveText('Completar');
		// Earlier toasts (plan, log) show to the left of the panel, without covering the button.
		if (await byTestId('toast').isExisting()) {
			const toast = await byTestId('toast').getLocation();
			const toastSize = await byTestId('toast').getSize();
			expect(toast.x + toastSize.width).toBeLessThanOrEqual(drawer.x);
		}
		const green = await cssColor('--nx-ok');
		await browser.waitUntil(async () => (await background('detail-complete')) === green, { timeoutMsg: 'the complete button is not green' });
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
		await expect(byTestId('detail-complete')).toHaveAttribute('data-completed', 'true');
		// Hovered it looks slightly lighter: read the colour at rest.
		await byTestId('detail-title').moveTo();
		const red = await cssColor('--nx-err');
		await browser.waitUntil(async () => (await background('detail-complete')) === red, { timeoutMsg: 'the reopen button is not red' });
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Completar');
	});
});
