import { browser, expect } from '@wdio/globals';
import type { FakeProjectItem } from '../../support/fake-github';
import { sprintBoard } from '../../support/fake-projects';
import { allByTestId, appReady, byTestId, connectGitHub, desktopNotifications, fakeGitHub, openSettings, reloadApp, trayMenu } from '../support';

const issue = (number: number, title: string): FakeProjectItem => ({
	id: `PVTI_${number}`,
	content: { type: 'Issue', id: `I_${number}`, number, title, repository: 'acme/api', assignees: ['octo-nexus'], bodyHtml: '<p>Texto de antes</p>' },
	values: { PVTSSF_status: 'opt_todo' }
});
const edit = (number: number, at: string, by: string, bodyHtml: string) =>
	fakeGitHub().updateItem(`PVTI_${number}`, (item) => (item.content?.type === 'Issue' ? { ...item, content: { ...item.content, bodyHtml, edited: { at, by } } } : item));
const notified = (count: number) => browser.waitUntil(() => desktopNotifications().length === count, { timeoutMsg: `there were never ${count} notifications` });
const marked = () => browser.execute(() => [...document.querySelectorAll('[data-testid="description-changed"]')].map((m) => m.closest('[data-task-id]')?.querySelector('[data-testid="task-title"]')?.textContent));

describe('Descriptions changed on GitHub', () => {
	before(async () => {
		const github = fakeGitHub();
		github.acceptToken('ghp_e2e_desc', { login: 'octo-nexus', name: null });
		github.addProject(sprintBoard);
		github.addItem('PVT_sprint', issue(1, 'Exportar informes'));
		github.addItem('PVT_sprint', issue(2, 'Limpiar logs'));
		await appReady();
		await connectGitHub('ghp_e2e_desc');
		await byTestId('project-add').click();
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		await byTestId('project-save').click();
		await byTestId('project-sync').click();
		await expect(byTestId('project-sync-result')).toHaveText(expect.stringContaining('2 nuevas'));
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		expect(desktopNotifications()).toEqual([]);
	});

	it('a change by someone else is announced and marks the task; the notification opens it', async () => {
		edit(1, '2026-12-01T10:00:00Z', 'marta-r', '<p>Texto nuevo</p>');
		await reloadApp();
		await notified(1);
		expect(desktopNotifications()).toEqual([['@marta-r cambió la descripción', 'acme/api#1 · Exportar informes']]);
		await browser.waitUntil(async () => JSON.stringify(await marked()) === '["Exportar informes"]', { timeoutMsg: 'the row was never marked' });
		const id = await browser.$('[data-testid="description-changed"]').$('./ancestor::li[1]').getAttribute('data-task-id');
		// What a click on the notification does.
		await trayMenu(`detail:${id}`);
		await expect(byTestId('detail-title')).toHaveText('Exportar informes');
		await expect(byTestId('detail-description-changed')).toHaveText(expect.stringContaining('@marta-r cambió la descripción el'));
		await expect(byTestId('detail-description')).toHaveText('Texto nuevo');
	});

	it('once opened, the task is no longer marked, also after a restart', async () => {
		await browser.waitUntil(async () => (await marked()).length === 0, { timeoutMsg: 'the mark did not go away' });
		await byTestId('drawer-close').click();
		await reloadApp();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		await (await allByTestId('task-row'))[0]!.$('[data-testid="task-title"]').click();
		await expect(byTestId('detail-description')).toBeDisplayed();
		await expect(byTestId('detail-description-changed')).not.toBeExisting();
		expect(desktopNotifications()).toHaveLength(1);
		await byTestId('drawer-close').click();
	});

	it('your own changes are not told, and with the preference off only the mark is left', async () => {
		edit(1, '2026-12-01T11:00:00Z', 'octo-nexus', '<p>Mío</p>');
		await openSettings('inbox');
		await byTestId('pref-notify-descriptions').click();
		await expect(byTestId('pref-notify-descriptions')).not.toBeSelected();
		edit(2, '2026-12-01T11:00:00Z', 'jlopez', '<p>Suyo</p>');
		await byTestId('nav-home').click();
		await expect(allByTestId('task-row')).toBeElementsArrayOfSize(2);
		await reloadApp();
		await browser.waitUntil(async () => JSON.stringify(await marked()) === '["Limpiar logs"]', { timeoutMsg: 'only the other task should be marked' });
		await browser.pause(500);
		expect(desktopNotifications()).toHaveLength(1);
	});
});
