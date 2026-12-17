import { browser, expect } from '@wdio/globals';
import { sprintBoard } from '../../support/fake-projects';
import { KEY, allByTestId, appReady, blur, byTestId, fakeGitHub, openSettings } from '../support';

const path = async () => new URL(await browser.getUrl()).pathname;
const breadcrumb = async () => String(await byTestId('breadcrumb').getProperty('textContent')).replace(/\s+/g, ' ').trim();

/**
 * Ajustes en seis subpáginas (rediseño 1.1): navegación lateral con atajos
 * 1–6, Projects e Inbox que piden conectar la cuenta, el paso a Projects tras
 * conectar y el alta de un Project en tres pasos.
 */
describe('Ajustes en subpáginas', () => {
	before(async () => {
		fakeGitHub().acceptToken('ghp_e2e_settings', { login: 'octo-nexus', name: null });
		fakeGitHub().addProject(sprintBoard);
		await appReady();
	});

	it('Ctrl+, abre la primera subpágina y la ruta lo dice', async () => {
		await blur();
		await browser.keys([KEY.ctrl, ',']);
		await browser.waitUntil(async () => (await path()) === '/settings/apariencia', { timeoutMsg: 'Ctrl+, did not open Apariencia' });
		await expect(byTestId('settings-title')).toHaveText('Apariencia');
		await expect(byTestId('settings-nav-apariencia')).toHaveAttribute('aria-current', 'page');
		expect(await breadcrumb()).toContain('Ajustes');
		expect(await breadcrumb()).toContain('Apariencia');
		expect(await allByTestId('settings-nav-apariencia').length).toBe(1);
	});

	it('1–6 cambian de subpágina; sin cuenta, Projects pide conectarla', async () => {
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

	it('escribiendo en un campo, los números son texto', async () => {
		await byTestId('github-token-input').click();
		await browser.keys('5');
		await browser.pause(300);
		expect(await path()).toBe('/settings/cuenta');
		await expect(byTestId('github-token-input')).toHaveValue('5');
	});

	it('tras conectar, «Gestionar los Projects» lleva al alta, que va en tres pasos', async () => {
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

	it('«Atajos de teclado» abre la ayuda', async () => {
		await openSettings('inbox');
		await expect(byTestId('follows-settings')).toBeDisplayed();
		await byTestId('settings-shortcuts').click();
		await expect(byTestId('shortcuts-help')).toBeDisplayed();
		await browser.keys(KEY.escape);
		await expect(byTestId('shortcuts-help')).not.toExist();
	});
});
