import { browser, expect } from '@wdio/globals';
import type { FakeProject, FakeProjectItem } from '../../support/fake-github';
import { KEY, allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, textsOf } from '../support';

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
		// Larga a propósito: el detalle necesita scroll y «Completar» tiene que seguir a la vista.
		bodyHtml: '<p>Hay que <strong>migrar</strong> la tabla.</p>' + Array.from({ length: 40 }, (_, i) => `<p>Paso ${i + 1} de la migración.</p>`).join(''),
		body: 'Hay que **migrar** la tabla.',
		thread: [{ author: 'marta-r', createdAt: '2026-12-01T10:00:00Z', bodyHtml: '<p>¿Lo hacemos <em>hoy</em>?</p>', body: '¿Lo hacemos _hoy_?' }]
	},
	values: { F_status: 'todo', F_estimate: 1, F_spent: 2.5, F_sprint: 'Sprint 12', F_domains: 'be' }
};

const top = async (testId: string) => (await byTestId(testId).getLocation()).y;
/**
 * Lo que hay en el portapapeles del sistema: se pega con un Ctrl+V real en un
 * campo temporal (la webview no deja leerlo por script sin un gesto del usuario).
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
 * Detalle de una tarea: el id en grande, las propiedades en una rejilla con
 * su etiqueta encima (incluidos los campos del Project como Sprint, Domains o
 * Spent), la descripción antes que el tiempo, imputar plegado, copiar el
 * markdown y «Completar» siempre a la vista abajo a la derecha.
 */
describe('Detalle de la tarea: cabecera, orden y acciones', () => {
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

	it('el id de la issue se ve grande, encima del título', async () => {
		await expect(byTestId('detail-issue')).toHaveText('acme/api#42');
		expect(parseFloat((await byTestId('detail-issue').getCSSProperty('font-size')).value as string)).toBeGreaterThanOrEqual(15);
		expect(await top('detail-issue')).toBeLessThan(await top('detail-title'));
	});

	it('las propiedades van en una rejilla con su etiqueta, y salen Spent, Sprint y Domains del Project', async () => {
		const labels = await browser.execute(() => [...document.querySelectorAll('[data-testid="detail-cell-label"]')].map((e) => e.textContent?.trim() ?? ''));
		expect(labels).toEqual(expect.arrayContaining(['Columna', 'Prioridad', 'Estimación', 'Fecha límite', 'Spent', 'Sprint', 'Domains', 'Plan']));
		expect(await textsOf('detail-field-value')).toEqual(['2.5', 'Sprint 12', 'Backend']);
		// El Status y la estimación ya tienen su celda: no se repiten como campos sueltos.
		expect(labels).not.toContain('Status');
		expect(labels).not.toContain('Estimate');
	});

	it('la descripción va antes que el tiempo, e imputar tiempo está plegado', async () => {
		await expect(byTestId('detail-description')).toBeDisplayed({ wait: 15_000 });
		expect(await top('detail-conversation')).toBeLessThan(await top('detail-time-hero'));
		await expect(byTestId('quick-log')).not.toBeExisting();
		await byTestId('detail-log-toggle').click();
		await expect(byTestId('quick-log')).toBeDisplayed();
		await expect(byTestId('entry-new-add')).toBeDisplayed();
		await byTestId('detail-log-toggle').click();
		await expect(byTestId('quick-log')).not.toBeExisting();
	});

	it('«Copiar markdown» copia la descripción y cada comentario tal cual se escribieron', async () => {
		await byTestId('detail-copy-description').click();
		await browser.waitUntil(async () => (await readClipboard()) === 'Hay que **migrar** la tabla.', { timeoutMsg: 'the description markdown was not copied' });
		expect(await textsOf('toast')).toContain('Markdown de la descripción copiado');
		await (await allByTestId('comment-copy'))[0]!.click();
		await browser.waitUntil(async () => (await readClipboard()) === '¿Lo hacemos _hoy_?', { timeoutMsg: 'the comment markdown was not copied' });
	});

	it('«Completar» está siempre a la vista abajo a la derecha, en verde; completada, «Reabrir» en rojo', async () => {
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
		const green = await cssColor('--nx-ok');
		await browser.waitUntil(async () => (await background('detail-complete')) === green, { timeoutMsg: 'the complete button is not green' });
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Reabrir');
		await expect(byTestId('detail-complete')).toHaveAttribute('data-completed', 'true');
		// Con el ratón encima se ve un poco más claro: se lee el color en reposo.
		await byTestId('detail-title').moveTo();
		const red = await cssColor('--nx-err');
		await browser.waitUntil(async () => (await background('detail-complete')) === red, { timeoutMsg: 'the reopen button is not red' });
		await byTestId('detail-complete').click();
		await expect(byTestId('detail-complete')).toHaveText('Completar');
	});
});
