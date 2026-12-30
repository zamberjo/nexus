import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, byTestId, connectGitHub, fakeGitHub, openedInBrowser, textsOf, openTimeLog } from '../support';

const issue: FakeProjectItem = {
	id: 'PVTI_42',
	content: {
		type: 'Issue',
		id: 'I_42',
		number: 42,
		title: 'Migrar usuarios',
		repository: 'acme/api',
		assignees: ['octo-nexus'],
		bodyHtml: [
			'<h2>Contexto</h2>',
			'<p>Hay que <strong>migrar</strong> la tabla <code>users</code>.</p>',
			'<ul><li><input type="checkbox" checked=""> Copiar datos</li><li><input type="checkbox"> Validar</li></ul>',
			'<p><a href="https://github.com/acme/api/pull/9">la PR</a> y <a href="javascript:window.__pwned=3">otro</a></p>',
			'<img src="https://example.invalid/x.png" onerror="window.__pwned=1">',
			'<script>window.__pwned = 2</script>'
		].join(''),
		thread: [
			{ author: 'marta-r', createdAt: '2026-12-01T10:00:00Z', bodyHtml: '<p>¿Lo hacemos <em>hoy</em>?</p>' },
			{ author: 'octo-nexus', createdAt: '2026-12-01T11:30:00Z', bodyHtml: '<pre><code>SELECT 1;</code></pre>' },
			{ author: 'jlopez', createdAt: '2026-12-01T12:00:00Z', bodyHtml: '<p>Ya está hablado</p>', minimized: 'resolved' }
		]
	},
	values: { PVTSSF_status: 'opt_todo', PVTF_estimate: 1 }
};

const totalMs = async () => Number(await byTestId('detail-total').getAttribute('data-ms'));

/**
 * A GitHub task's detail shows its description and comments formatted
 * (sanitised: no scripts) and the total time in large type, which runs with
 * the timer.
 */
describe('Detail: description, comments and total time', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_conversation', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue);
		await appReady();
		await connectGitHub('ghp_e2e_conversation');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-estimate')).toHaveValue('PVTF_estimate');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('1 nuevas'));
		await byTestId('nav-home').click();
		await appReady();
		await byTestId('task-title').click();
		await expect(byTestId('detail-title')).toHaveText('Migrar usuarios');
	});

	it('the description is formatted: headings, bold, code and task list', async () => {
		const description = byTestId('detail-description');
		await expect(description).toBeDisplayed();
		await expect(description.$('h2')).toHaveText('Contexto');
		await expect(description.$('strong')).toHaveText('migrar');
		await expect(description.$('code')).toHaveText('users');
		const boxes = description.$$('input[type="checkbox"]');
		await expect(boxes).toBeElementsArrayOfSize(2);
		expect(await boxes.map((b) => b.isSelected())).toEqual([true, false]);
		expect(await boxes.map((b) => b.isEnabled())).toEqual([false, false]);
	});

	it('nothing dangerous reaches the app: no scripts, no onerror, no javascript: links', async () => {
		await browser.pause(500);
		expect(await browser.execute(() => (window as unknown as { __pwned?: number }).__pwned ?? null)).toBeNull();
		const html = String(await byTestId('detail-description').getProperty('innerHTML'));
		expect(html).not.toContain('<script');
		expect(html).not.toContain('onerror');
		expect(html).not.toContain('javascript:');
	});

	it('comments show with their author and formatting', async () => {
		await expect(byTestId('detail-comment-count')).toHaveText('3');
		expect(await textsOf('comment-author')).toEqual(['marta-r', 'octo-nexus', 'jlopez']);
		await expect((await allByTestId('comment-body'))[0]!.$('em')).toHaveText('hoy');
		await expect((await allByTestId('comment-body'))[1]!.$('pre code')).toHaveText('SELECT 1;');
	});

	it('a comment hidden on GitHub starts folded, with the reason, and can be read', async () => {
		await expect(allByTestId('comment-body')).toBeElementsArrayOfSize(2);
		await expect(byTestId('comment-hidden')).toHaveText('Oculto: resuelto');
		await byTestId('comment-hidden').click();
		await expect((await allByTestId('comment-body'))[2]!).toHaveText('Ya está hablado');
		await byTestId('comment-hidden').click();
		await expect(allByTestId('comment-body')).toBeElementsArrayOfSize(2);
	});

	it('a GitHub link in the text opens in the browser', async () => {
		await byTestId('detail-description').$('a=la PR').click();
		await browser.waitUntil(async () => openedInBrowser().includes('https://github.com/acme/api/pull/9'), { timeoutMsg: 'the link was not opened' });
	});

	it('the total time shows in large type and runs with the timer, adding what was already logged', async () => {
		await expect(byTestId('detail-total')).toHaveText('0:00:00');
		await openTimeLog();
		await browser.$('[data-testid="quick-log-preset"][data-minutes="30"]').click();
		await byTestId('quick-log-add').click();
		await expect(byTestId('detail-total')).toHaveText('0:30:00');
		await expect(byTestId('detail-vs-estimate')).toHaveText('50% de 1h estimadas');

		await byTestId('detail-timer').click();
		await expect(byTestId('detail-block')).toBeDisplayed();
		const first = await totalMs();
		// The screen repaints every second: after 2.2 s it has moved on at least one.
		await browser.pause(2_200);
		expect(await totalMs()).toBeGreaterThanOrEqual(first + 1_000);
		expect(await totalMs()).toBeGreaterThan(30 * 60_000);
		await byTestId('detail-timer').click();
	});

	it('a local task asks GitHub for nothing', async () => {
		await byTestId('drawer-close').click();
		await byTestId('task-new-title').setValue('Tarea local');
		await browser.keys(KEY.enter);
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		const before = fakeGitHub().requests.filter((r) => r.operation === 'IssueConversation').length;
		await (await allByTestId('task-row'))[1]!.$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-title')).toHaveText('Tarea local');
		await expect(byTestId('detail-conversation')).not.toBeExisting();
		expect(fakeGitHub().requests.filter((r) => r.operation === 'IssueConversation')).toHaveLength(before);
	});
});
