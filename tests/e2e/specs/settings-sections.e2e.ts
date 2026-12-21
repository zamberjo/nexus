import { browser, expect } from '@wdio/globals';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, fakeGitHub, openSettings } from '../support';

const path = async () => new URL(await browser.getUrl()).pathname;
const breadcrumb = async () => String(await byTestId('breadcrumb').getProperty('textContent')).replace(/\s+/g, ' ').trim();

/**
 * Settings in six subpages (redesign 1.1): side navigation with shortcuts
 * 1–6, Projects and Inbox asking to connect the account, the move to Projects
 * after connecting and adding a Project in three steps.
 */
describe('Settings in subpages', () => {
	before(async () => {
		fakeGitHub().acceptToken('ghp_e2e_settings', { login: 'octo-nexus', name: null });
		fakeGitHub().addProject(sprintBoard);
		await appReady();
	});

	it('Ctrl+, opens the first subpage and the breadcrumb shows it', async () => {
		await blur();
		await browser.keys([KEY.ctrl, ',']);
		await browser.waitUntil(async () => (await path()) === '/settings/apariencia', { timeoutMsg: 'Ctrl+, did not open Apariencia' });
		await expect(byTestId('settings-title')).toHaveText('Apariencia');
		await expect(byTestId('settings-nav-apariencia')).toHaveAttribute('aria-current', 'page');
		expect(await breadcrumb()).toContain('Ajustes');
		expect(await breadcrumb()).toContain('Apariencia');
		expect(await allByTestId('settings-nav-apariencia').length).toBe(1);
	});

	it('1–6 switch subpage; without an account, Projects asks to connect it', async () => {
		await blur();
		await browser.keys('4');
		await browser.waitUntil(async () => (await path()) === '/settings/projects', { timeoutMsg: '4 did not open Projects' });
		await expect(byTestId('settings-needs-account')).toBeDisplayed();
		await browser.keys('6');
		await browser.waitUntil(async () => (await path()) === '/settings/datos');
		await expect(byTestId('reset-open')).toBeDisplayed();
		await browser.keys('2');
		await browser.waitUntil(async () => (await path()) === '/settings/preferencias');
		await expect(byTestId('estimate-presets')).toBeDisplayed();
		await browser.keys('3');
		await browser.waitUntil(async () => (await path()) === '/settings/cuenta');
	});

	it('while typing in a field, digits are text', async () => {
		await byTestId('github-token-input').click();
		await browser.keys('5');
		await browser.pause(300);
		expect(await path()).toBe('/settings/cuenta');
		await expect(byTestId('github-token-input')).toHaveValue('5');
	});

	it('after connecting, «Gestionar los Projects» leads to adding a Project, in three steps', async () => {
		await byTestId('github-token-input').setValue('ghp_e2e_settings');
		await byTestId('github-connect').click();
		await expect(byTestId('github-account')).toBeDisplayed();
		await byTestId('github-next-projects').click();
		await browser.waitUntil(async () => (await path()) === '/settings/projects', { timeoutMsg: 'the next step did not open Projects' });
		await expect(byTestId('projects-empty')).toBeDisplayed();
		await byTestId('project-add').click();
		await expect(byTestId('project-add-form')).toBeDisplayed();
		const reached = () => browser.execute(() => [...document.querySelectorAll('[data-testid="project-step"]')].map((s) => s.getAttribute('data-reached')));
		expect(await reached()).toEqual(['true', 'false', 'false']);
		await expect(browser.$$('[data-testid="project-select"] option')).toBeElementsArrayOfSize(2);
		await byTestId('project-select').selectByAttribute('value', 'PVT_sprint');
		await expect(byTestId('field-status')).toHaveValue('PVTSSF_status');
		expect(await reached()).toEqual(['true', 'true', 'true']);
		await byTestId('project-save').click();
		await expect(byTestId('project-config')).toBeDisplayed();
		await expect(byTestId('project-add-form')).not.toExist();
	});

	it('«Atajos de teclado» opens the help', async () => {
		await openSettings('inbox');
		await expect(byTestId('follows-settings')).toBeDisplayed();
		await byTestId('settings-shortcuts').click();
		await expect(byTestId('shortcuts-help')).toBeDisplayed();
		await browser.keys(KEY.escape);
		await expect(byTestId('shortcuts-help')).not.toExist();
	});
});
