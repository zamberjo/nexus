import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem, FakeSearchItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, connectGitHub, fakeGitHub, openedInBrowser, textsOf, openSettings } from '../support';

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
	lastComment: { author: 'octo-nexus', createdAt: ago(60) },
	// Closes the assigned issue, which is a task of the Project.
	linkedIssues: [{ repository: 'acme/api', number: 1236, title: 'Error 500 al exportar en Safari' }],
	bodyHtml: '<p>Añade reintentos.</p>',
	reviews: [{ author: 'jlopez', state: 'CHANGES_REQUESTED', createdAt: ago(60), bodyHtml: '<p>Falta el backoff exponencial</p>', comments: [{ path: 'src/queue.ts', bodyHtml: '<p>Aquí, con jitter</p>' }, { path: 'src/old.ts', bodyHtml: '<p>Ya no aplica</p>', thread: 'outdated' }] }]
};
const draft: FakeSearchItem = { type: 'PullRequest', id: 'PR_1241', number: 1241, title: 'Skeletons del dashboard', repository: 'acme/web', updatedAt: ago(2 * 24 * 60), isDraft: true };

/** The assigned issue is also in a Project Nexus follows: it is a task and can be planned. */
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
 * GitHub Inbox: what is asked of you (reviews, mentions, assignments), your PRs
 * that need something and your drafts, with keyboard triage mirrored on
 * GitHub, a detail with conversation and commenting, followed repos and saved
 * searches.
 */
describe('GitHub Inbox', () => {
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

	it('Alt+4 opens it grouped by what is asked of you, your PRs and what is waiting, with the reason for each', async () => {
		await openInbox();
		expect(await textsOf('gh-group-title')).toEqual(['Me piden algo', 'Mis PRs que necesitan acción', 'Borradores y esperando review']);
		expect(await rowKeys()).toEqual(['acme/api#398', 'acme/api#1236', 'acme/web#1230', 'acme/api#427', 'acme/web#1241']);
		expect(await textsOf('gh-reason')).toEqual(['Te mencionó en una issue', 'Te asignó la issue', 'Review pedida a ti', 'Cambios pedidos', 'Borrador']);
	});

	it('the sidebar highlights what is urgent: the mention and the requested review', async () => {
		await expect(byTestId('nav-github-count')).toHaveText('2');
		await expect(byTestId('nav-github-count')).toHaveAttribute('data-urgent', 'true');
	});

	it('V L switches to the dense list, V G goes back, and 1 filters «Me piden algo»', async () => {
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

	it('e marks as done: it leaves the list, is marked on GitHub and Ctrl+Z brings it back', async () => {
		expect(await selectedKey()).toBe('acme/api#398');
		await blur();
		await browser.keys('e');
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/api#398'), { timeoutMsg: 'the item did not leave the inbox' });
		await browser.waitUntil(async () => fakeGitHub().threadActions.some((a) => a.action === 'done' && a.threadId === '9001'), { timeoutMsg: 'GitHub did not get the thread as done' });
		expect(await selectedKey()).toBe('acme/api#1236');
		await browser.keys([KEY.ctrl, 'z']);
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/api#398'), { timeoutMsg: 'undo did not bring it back' });
	});

	it('after undoing, the next one stays selected; s snoozes it with the menu (2 = tomorrow)', async () => {
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#1236');
		await blur();
		await browser.keys('j');
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/web#1230', { timeoutMsg: 'j did not follow the order on screen' });
		await browser.keys('s');
		await expect(byTestId('gh-snooze-menu')).toBeDisplayed();
		await browser.keys('2');
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/web#1230'), { timeoutMsg: 'the snoozed item stayed' });
	});

	it('p plans for today what is already a task, and m mutes the thread', async () => {
		await blur();
		await browser.keys('k');
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#1236');
		await browser.keys('p');
		await browser.waitUntil(async () => (await textsOf('toast')).some((t) => t.includes('en el plan de hoy')), { timeoutMsg: 'it was not planned' });
		await browser.keys('m');
		await browser.waitUntil(async () => !(await rowKeys()).includes('acme/api#1236'), { timeoutMsg: 'the muted item stayed' });
		await byTestId('nav-home').click();
		await appReady();
		expect(await textsOf('task-title')).toContain('Error 500 al exportar en Safari');
	});

	it('↵ opens the detail with why you see it and the conversation; Ctrl+↵ posts a comment', async () => {
		await openInbox();
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#398');
		// The review is snoozed: the only urgent item is the mention.
		await expect(byTestId('nav-github-count')).toHaveText('1');
		await expect(byTestId('nav-github-count')).toHaveAttribute('data-urgent', 'true');
		await blur();
		await browser.keys(KEY.enter);
		await expect(byTestId('gh-drawer')).toBeDisplayed();
		await expect(byTestId('gh-drawer-title')).toHaveText('Migrar cola de webhooks');
		await expect(byTestId('gh-drawer-why')).toHaveText(expect.stringContaining('@jlopez te mencionó'));
		await browser.waitUntil(async () => (await allByTestId('gh-comment')).length === 2, { timeoutMsg: 'the conversation never loaded' });
		// Opening the detail marks it as read: nothing is urgent any more and the counter turns grey with what is still unread.
		await expect(byTestId('nav-github-count')).toHaveAttribute('data-urgent', 'false');
		await expect(byTestId('nav-github-count')).toHaveText('1');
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

	it('your PR shows the issue it closes; from its detail you see what is asked, time its task and open it', async () => {
		await expect(browser.$('[data-testid="gh-row"][data-key="acme/api#427"] [data-testid="gh-linked"]')).toHaveText('→ acme/api#1236');
		await browser.$('[data-testid="gh-row"][data-key="acme/api#427"] [data-testid="gh-title"]').click();
		await expect(byTestId('gh-drawer')).toHaveAttribute('data-key', 'acme/api#427');
		await expect(byTestId('gh-drawer-why')).toHaveText(expect.stringContaining('@jlopez pidió cambios en tu PR'));
		await expect(byTestId('gh-drawer-linked-issue')).toHaveAttribute('data-key', 'acme/api#1236');
		await expect(byTestId('gh-drawer-linked-open')).toHaveText('Abrir tarea');
		await browser.waitUntil(async () => (await textsOf('gh-review-state')).includes('Pidió cambios'), { timeoutMsg: 'the review never showed' });
		expect(await textsOf('gh-review-path')).toEqual(['src/queue.ts', 'src/old.ts']);
		await expect(byTestId('comment-hidden')).toHaveText('Oculto: desactualizado');
		// Timing on the PR times the task of the issue it closes.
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
		// With the keyboard: i opens the issue of the selected PR.
		await browser.waitUntil(async () => (await selectedKey()) === 'acme/api#427');
		await blur();
		await browser.keys('i');
		await expect(byTestId('detail-title')).toHaveText('Error 500 al exportar en Safari');
		await browser.keys(KEY.escape);
		await browser.keys([KEY.ctrl, '.']);
	});

	it('a repo followed in Settings has its releases arrive in «Seguimiento»', async () => {
		fakeGitHub().releases.set('acme/infra', [{ tagName: 'v2.14.0', name: 'v2.14.0 · nodos GKE', publishedAt: ago(30) }]);
		await openSettings('inbox');
		await byTestId('follow-new').setValue('acme/infra');
		await byTestId('follow-add').click();
		await expect(byTestId('follow-row')).toHaveAttribute('data-repo', 'acme/infra');
		await browser.$('[data-testid="follow-row"] [data-testid="follow-level"][data-level="releases"]').click();
		await expect(browser.$('[data-testid="follow-row"] [data-testid="follow-level"][data-level="releases"]')).toHaveAttribute('aria-checked', 'true');
		await openInbox();
		await browser.waitUntil(async () => (await rowKeys()).includes('acme/infra@v2.14.0'), { timeoutMsg: 'the release never arrived' });
		expect(await textsOf('gh-group-title')).toContain('Seguimiento');
	});

	it('a saved search is validated while typing, shows in the sidebar and lists its results', async () => {
		await openSettings('inbox');
		await byTestId('search-query').setValue('is:issue is:open label:bug no:assignee');
		await expect(byTestId('search-check')).toHaveText(expect.stringContaining('2'));
		await byTestId('search-name').setValue('Bugs sin asignar');
		// The notices of the tests above sit over the button for up to 8 s.
		await browser.waitUntil(async () => (await allByTestId('toast')).length === 0, { timeout: 10_000, timeoutMsg: 'the notices never went away' });
		await byTestId('search-save').click();
		await browser.waitUntil(async () => String(await byTestId('search-row-name').getProperty('textContent')) === 'Bugs sin asignar', { timeoutMsg: 'the saved search was not listed' });
		await byTestId('nav-saved-search').click();
		await browser.waitUntil(async () => String(await byTestId('gh-search-title').getProperty('textContent')) === 'Bugs sin asignar', { timeoutMsg: 'the saved search did not open' });
		await browser.waitUntil(async () => (await allByTestId('gh-search-row')).length === 2, { timeoutMsg: 'the saved search showed no results' });
		await expect(byTestId('gh-search-end')).toHaveText('Fin de los resultados · 2 de 2');
		await byTestId('gh-search-remove').click();
		await expect(byTestId('nav-saved-search')).not.toBeExisting();
	});

	it('with a token that cannot read notifications, the Inbox keeps working and explains why', async () => {
		fakeGitHub().notificationsForbidden = true;
		await byTestId('nav-home').click();
		await appReady();
		await openInbox();
		await expect(byTestId('gh-no-notifications')).toBeDisplayed({ wait: 15_000 });
		expect(await rowKeys()).toContain('acme/api#398');
	});
});
