import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem, FakeSearchItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, openedInBrowser, textsOf } from '../support';

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

const review: FakeSearchItem = { type: 'PullRequest', id: 'PR_1230', number: 1230, title: 'Resumen de facturas por cliente', repository: 'acme/web', author: 'asantos', updatedAt: ago(14), reviewRequests: [{ login: 'octo-nexus' }], checks: { state: 'SUCCESS', runs: [{ name: 'unit', conclusion: 'SUCCESS' }] } };
const mention: FakeSearchItem = {
	type: 'Issue',
	id: 'I_398',
	number: 398,
	title: 'Migrar cola de webhooks',
	repository: 'acme/api',
	author: 'marta-r',
	updatedAt: ago(5),
	lastComment: { author: 'jlopez', createdAt: ago(5) },
	bodyHtml: '<p>Hay que mover la cola a <strong>SQS</strong>.</p>',
	thread: [{ author: 'jlopez', createdAt: ago(5), bodyHtml: '<p>@octo-nexus ¿lo miras tú?</p>' }]
};
const assigned: FakeSearchItem = { type: 'Issue', id: 'I_1236', number: 1236, title: 'Error 500 al exportar en Safari', repository: 'acme/api', author: 'asantos', updatedAt: ago(120), assignedBy: 'asantos' };
const changes: FakeSearchItem = {
	type: 'PullRequest',
	id: 'PR_427',
	number: 427,
	title: 'Cola con reintentos exponenciales',
	repository: 'acme/api',
	updatedAt: ago(60),
	reviewDecision: 'CHANGES_REQUESTED',
	lastComment: { author: 'jlopez', createdAt: ago(60) },
	// Cierra la issue asignada, que es una tarea del Project.
	linkedIssues: [{ repository: 'acme/api', number: 1236, title: 'Error 500 al exportar en Safari' }],
	bodyHtml: '<p>Añade reintentos.</p>',
	reviews: [{ author: 'jlopez', state: 'CHANGES_REQUESTED', createdAt: ago(60), bodyHtml: '<p>Falta el backoff exponencial</p>', comments: [{ path: 'src/queue.ts', bodyHtml: '<p>Aquí, con jitter</p>' }] }]
};
const draft: FakeSearchItem = { type: 'PullRequest', id: 'PR_1241', number: 1241, title: 'Skeletons del dashboard', repository: 'acme/web', updatedAt: ago(2 * 24 * 60), isDraft: true };

/** La issue asignada también está en un Project que Nexus sigue: es una tarea y se puede planificar. */
const projectIssue: FakeProjectItem = {
	id: 'PVTI_1236',
	content: { type: 'Issue', id: 'I_1236', number: 1236, title: 'Error 500 al exportar en Safari', repository: 'acme/api', assignees: ['octo-nexus'] },
	values: { PVTSSF_status: 'opt_todo' }
};

const rowKeys = () => browser.execute(() => [...document.querySelectorAll('[data-testid="gh-row"]')].map((r) => r.getAttribute('data-key') ?? ''));
const selectedKey = () => browser.execute(() => document.querySelector('[data-testid="gh-row"][data-selected="true"]')?.getAttribute('data-key') ?? null);

async function openInbox() {
	await blur();
	await browser.keys([KEY.alt, '4']);
	await browser.waitUntil(async () => (await rowKeys()).length > 0, { timeoutMsg: 'the GitHub inbox never loaded' });
}

/**
 * Inbox de GitHub: lo que te piden (reviews, menciones, asignaciones), tus PRs
 * que necesitan algo y tus borradores, con triaje desde el teclado que se
 * refleja en GitHub, detalle con conversación y comentario, repos seguidos y
 * búsquedas guardadas.
 */
describe('Inbox de GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_inbox', { login: 'octo-nexus', name: null });
		github.searches.push(
			{ match: 'review-requested:@me', items: [review] },
			{ match: 'mentions:@me', items: [mention] },
			{ match: 'assignee:@me', items: [assigned] },
			{ match: 'author:@me', items: [changes, draft] },
			{ match: 'label:bug no:assignee', items: [assigned, mention] }
		);
		github.notifications.push({ id: '9001', reason: 'mention', unread: true, updatedAt: ago(5), subject: { title: mention.title, type: 'Issue', repository: 'acme/api', number: 398 } });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', projectIssue);
		await appReady();
		await connectGitHub('ghp_e2e_inbox');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
	});

	it('Alt+4 lo abre agrupado por lo que te piden, tus PRs y lo que espera, con el motivo de cada uno', async () => {
		await openInbox();
		expect(await textsOf('gh-group-title')).toEqual(['Me piden algo', 'Mis PRs que necesitan acción', 'Borradores y esperando review']);
		expect(await rowKeys()).toEqual(['acme/api#398', 'acme/web#1230', 'acme/api#1236', 'acme/api#427', 'acme/web#1241']);
		expect(await textsOf('gh-reason')).toEqual(['Te mencionó en una issue', 'Review pedida a ti', 'Te asignó la issue', 'Cambios pedidos', 'Borrador']);
	});

	it('la barra lateral resalta lo urgente: la mención y la review pedida', async () => {
		await expect(byTestId('nav-github-count')).toHaveText('2');
		await expect(byTestId('nav-github-count')).toHaveAttribute('data-urgent', 'true');
	});

	it('V L pasa a la lista densa, V G vuelve, y 1 filtra «Me piden algo»', async () => {
		await blur();
		await browser.keys('v');
		await browser.keys('l');
		await expect(byTestId('gh-dense')).toBeDisplayed();
		await blur();
		await browser.keys('v');
		await browser.keys('g');
		await expect(allByTestId('gh-group')).toBeElementsArrayOfSize(3);
		await blur();
		await browser.keys('1');
		await browser.waitUntil(async () => (await rowKeys()).length === 3, { timeoutMsg: 'filtering by group 1 did not work' });
		await blur();
		await browser.keys('1');
		await browser.waitUntil(async () => (await rowKeys()).length === 5);
	});

	it('e marca como hecho: sale de la lista, se marca en GitHub y Ctrl+Z lo devuelve', async () => {
		expect(await selectedKey()).toBe('acme/api#398');
		await blur();
		await browser.keys('e');
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/api#398'), { timeoutMsg: 'the item did not leave the inbox' });
		await browser.waitUntil(async () => fakeGitHub().threadActions.some((a) => a.action === 'done' && a.threadId === '9001'), { timeoutMsg: 'GitHub did not get the thread as done' });
		expect(await selectedKey()).toBe('acme/web#1230');
		await browser.keys([KEY.ctrl, 'z']);
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/api#398'), { timeoutMsg: 'undo did not bring it back' });
	});

	it('tras deshacer sigue seleccionado el siguiente; s lo pospone con el menú (2 = mañana)', async () => {
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/web#1230');
		await blur();
		await browser.keys('s');
		await expect(byTestId('gh-snooze-menu')).toBeDisplayed();
		await browser.keys('2');
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/web#1230'), { timeoutMsg: 'the snoozed item stayed' });
	});

	it('p planifica para hoy lo que ya es tarea, y m silencia el hilo', async () => {
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#1236');
		await blur();
		await browser.keys('p');
		await browser.waitUntil(async () => (await textsOf('toast')).some((t) => t.includes('en el plan de hoy')), { timeoutMsg: 'it was not planned' });
		await browser.keys('m');
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/api#1236'), { timeoutMsg: 'the muted item stayed' });
		await byTestId('nav-home').click();
		await appReady();
		expect(await textsOf('task-title')).toContain('Error 500 al exportar en Safari');
	});

	it('↵ abre el detalle con por qué lo ves y la conversación; se comenta con Ctrl+↵', async () => {
		await openInbox();
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#398');
		// La review está pospuesta: lo único urgente es la mención.
		await expect(byTestId('nav-github-count')).toHaveText('1');
		await expect(byTestId('nav-github-count')).toHaveAttribute('data-urgent', 'true');
		await blur();
		await browser.keys(KEY.enter);
		await expect(byTestId('gh-drawer')).toBeDisplayed();
		await expect(byTestId('gh-drawer-title')).toHaveText('Migrar cola de webhooks');
		await expect(byTestId('gh-drawer-why')).toHaveText(expect.stringContaining('@jlopez te mencionó'));
		await browser.waitUntil(async () => (await allByTestId('gh-comment')).length === 2, { timeoutMsg: 'the conversation never loaded' });
		// Abrir el detalle lo marca como leído: ya no hay urgentes y el contador pasa a gris con lo que queda sin leer.
		await expect(byTestId('nav-github-count')).toHaveAttribute('data-urgent', 'false');
		await expect(byTestId('nav-github-count')).toHaveText('2');
		await byTestId('gh-comment-input').setValue('Lo miro ahora');
		await browser.keys([KEY.ctrl, KEY.enter]);
		await browser.waitUntil(async () => fakeGitHub().comments.some((c) => c.subjectId === 'I_398' && c.body === 'Lo miro ahora'), { timeoutMsg: 'the comment never reached GitHub' });
		await expect(byTestId('gh-comment-input')).toHaveValue('');
		await blur();
		await browser.keys('o');
		await browser.waitUntil(async () => openedInBrowser().includes('https://github.com/acme/api/issues/398'), { timeoutMsg: 'o did not open it on GitHub' });
		await browser.keys(KEY.escape);
		await expect(byTestId('gh-drawer')).not.toBeExisting();
	});

	it('una PR tuya enseña la issue que cierra; desde su detalle se ve lo que piden, se cronometra su tarea y se abre', async () => {
		await expect(browser.$('[data-testid="gh-row"][data-key="acme/api#427"] [data-testid="gh-linked"]')).toHaveText('→ acme/api#1236');
		await browser.$('[data-testid="gh-row"][data-key="acme/api#427"] [data-testid="gh-title"]').click();
		await expect(byTestId('gh-drawer')).toHaveAttribute('data-key', 'acme/api#427');
		await expect(byTestId('gh-drawer-linked-issue')).toHaveAttribute('data-key', 'acme/api#1236');
		await expect(byTestId('gh-drawer-linked-open')).toHaveText('Abrir tarea');
		await browser.waitUntil(async () => (await textsOf('gh-review-state')).includes('Pidió cambios'), { timeoutMsg: 'the review never showed' });
		expect(await textsOf('gh-review-path')).toEqual(['src/queue.ts']);
		// Cronometrar en la PR cronometra la tarea de la issue que cierra.
		await byTestId('gh-drawer-timer').click();
		await browser.waitUntil(async () => String(await byTestId('timer-bar').getProperty('textContent')).includes('Error 500 al exportar en Safari'), {
			timeoutMsg: 'the timer did not start on the linked issue task'
		});
		await byTestId('gh-drawer-linked-open').click();
		await expect(byTestId('drawer')).toBeDisplayed();
		await expect(byTestId('detail-title')).toHaveText('Error 500 al exportar en Safari');
		await expect(byTestId('gh-drawer')).not.toBeExisting();
		await browser.keys(KEY.escape);
		await expect(byTestId('drawer')).not.toBeExisting();
		// Con el teclado: i abre la issue de la PR seleccionada.
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#427');
		await blur();
		await browser.keys('i');
		await expect(byTestId('detail-title')).toHaveText('Error 500 al exportar en Safari');
		await browser.keys(KEY.escape);
		await browser.keys([KEY.ctrl, '.']);
	});

	it('en Ajustes se sigue un repo y sus releases llegan a «Seguimiento»', async () => {
		fakeGitHub().releases.set('acme/infra', [{ tagName: 'v2.14.0', name: 'v2.14.0 · nodos GKE', publishedAt: ago(30) }]);
		await byTestId('nav-settings').click();
		await byTestId('follow-new').setValue('acme/infra');
		await byTestId('follow-add').click();
		await expect(byTestId('follow-row')).toHaveAttribute('data-repo', 'acme/infra');
		await browser.$('[data-testid="follow-row"] [data-testid="follow-level"][data-level="releases"]').click();
		await expect(browser.$('[data-testid="follow-row"] [data-testid="follow-level"][data-level="releases"]')).toHaveAttribute('aria-checked', 'true');
		await openInbox();
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/infra@v2.14.0'), { timeoutMsg: 'the release never arrived' });
		expect(await textsOf('gh-group-title')).toContain('Seguimiento');
	});

	it('una búsqueda guardada se valida mientras se escribe, sale en la barra lateral y enseña sus resultados', async () => {
		await byTestId('nav-settings').click();
		await byTestId('search-query').setValue('is:issue is:open label:bug no:assignee');
		await expect(byTestId('search-check')).toHaveText(expect.stringContaining('2'));
		await byTestId('search-name').setValue('Bugs sin asignar');
		await byTestId('search-save').click();
		await browser.waitUntil(async () => String(await byTestId('search-row-name').getProperty('textContent')) === 'Bugs sin asignar', { timeoutMsg: 'the saved search was not listed' });
		await byTestId('nav-saved-search').click();
		await browser.waitUntil(async () => String(await byTestId('gh-search-title').getProperty('textContent')) === 'Bugs sin asignar', { timeoutMsg: 'the saved search did not open' });
		await browser.waitUntil(async () => (await allByTestId('gh-search-row')).length === 2, { timeoutMsg: 'the saved search showed no results' });
		await expect(byTestId('gh-search-end')).toHaveText('Fin de los resultados · 2 de 2');
		await byTestId('gh-search-remove').click();
		await expect(byTestId('nav-saved-search')).not.toBeExisting();
	});

	it('con un token que no puede leer notificaciones, el Inbox sigue y lo explica', async () => {
		fakeGitHub().notificationsForbidden = true;
		await byTestId('nav-home').click();
		await appReady();
		await openInbox();
		await expect(byTestId('gh-no-notifications')).toBeDisplayed({ wait: 15_000 });
		expect(await rowKeys()).toContain('acme/api#398');
	});
});
