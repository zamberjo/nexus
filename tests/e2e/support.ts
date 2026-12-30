import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { $, browser, expect } from '@wdio/globals';
import type { FakeGitHub } from '../support/fake-github';

/** This spec's fake GitHub (started by `wdio.conf.ts`; the app points at it). */
export function fakeGitHub(): FakeGitHub {
	const github = (globalThis as { nexusFakeGitHub?: FakeGitHub }).nexusFakeGitHub;
	if (github === undefined) throw new Error('fake GitHub not started: run the spec through wdio.conf.ts');
	return github;
}

/** URLs the app asked to open in the system browser (Rust writes them to `NEXUS_BROWSER_LOG`). */
export function openedInBrowser(): string[] {
	const dir = process.env['NEXUS_DATA_DIR'];
	if (dir === undefined) throw new Error('NEXUS_DATA_DIR not set: run the spec through wdio.conf.ts');
	const log = join(dir, 'browser.log');
	return existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l !== '') : [];
}

export const byTestId = (id: string) => $(`[data-testid="${id}"]`);

/** Operations a sync (automatic or manual) sends: re-read the columns, pull and push. */
const SYNC_OPERATIONS = new Set(['ProjectFields', 'ProjectItems', 'ItemDetails', 'SetItemNumber', 'SetItemSingleSelect', 'ClearItemField']);
/** The GitHub Inbox also refreshes on its own at start-up: its reads don't count either. */
const INBOX_OPERATIONS = new Set(['InboxSearch', 'RepositoryReleases', 'GET /notifications']);
/** The account page asks who to suggest as sync scope. */
const SCOPE_OPERATIONS = new Set(['ViewerOwners']);

/** GitHub requests since `from` that the app doesn't send on its own (e.g. asking for the viewer again). */
export function nonSyncRequestsSince(from: number) {
	return fakeGitHub()
		.requests.slice(from)
		.filter((r) => ![SYNC_OPERATIONS, INBOX_OPERATIONS, SCOPE_OPERATIONS].some((known) => known.has(r.operation ?? '')));
}

/**
 * Waits until Today has loaded: its status line (screen-reader only, hence
 * `textContent`) already says "hoy …".
 */
export async function appReady(): Promise<void> {
	await browser.waitUntil(async () => String(await byTestId('db-status').getProperty('textContent')).startsWith('hoy '), {
		timeoutMsg: 'the Today view never loaded'
	});
}

/** Settings subpages (redesign 1.1), in the order of their 1–6 shortcuts. */
export type SettingsSection = 'apariencia' | 'preferencias' | 'cuenta' | 'projects' | 'inbox' | 'datos';

/**
 * Opens Settings on the `section` subpage. Coming from Today, it first waits
 * for it to load: a click while SvelteKit is still mounting its router is
 * lost, and the automatic sync that starts with the app delays it. On a busy
 * machine a click can still be lost (a toast going away, a busy router), so
 * it retries.
 */
export async function openSettings(section: SettingsSection = 'apariencia'): Promise<void> {
	if (new URL(await browser.getUrl()).pathname === '/') await appReady();
	const at = async () => new URL(await browser.getUrl()).pathname === `/settings/${section}`;
	await browser.waitUntil(
		async () => {
			if (await at()) return true;
			if (!new URL(await browser.getUrl()).pathname.startsWith('/settings/')) await byTestId('nav-settings').click();
			else await byTestId(`settings-nav-${section}`).click();
			await browser.pause(300);
			return at();
		},
		{ timeout: 15_000, interval: 500, timeoutMsg: `the settings section ${section} did not open` }
	);
	await expect(byTestId('settings-section')).toHaveAttribute('data-section', section);
}

/**
 * Goes to Settings › Account, connects with `token` (which the spec must have
 * accepted in the fake GitHub) and ends on Settings › Projects, the next
 * step. Waits for the form to show before typing.
 */
export async function connectGitHub(token: string): Promise<void> {
	await openSettings('cuenta');
	await expect(byTestId('github-token-input')).toBeDisplayed();
	await byTestId('github-token-input').setValue(token);
	await byTestId('github-connect').click();
	await expect(byTestId('github-account')).toBeDisplayed();
	await openSettings('projects');
	await expect(byTestId('project-add')).toBeDisplayed();
}

/** Reloads the webview: the app reads everything again from SQLite and the keychain. */
export async function reloadApp(): Promise<void> {
	await browser.refresh();
}

/** WebDriver special keys for `browser.keys` (modifiers are released at the end of the call). */
export const KEY = {
	ctrl: '',
	shift: '\uE008',
	alt: '',
	tab: '',
	enter: '',
	escape: '',
	arrowLeft: '',
	arrowUp: '',
	arrowRight: '',
	arrowDown: '',
	home: '\uE011',
	end: '\uE010',
	pageDown: '\uE00F',
	backspace: ''
} as const;

export const allByTestId = (id: string) => browser.$$(`[data-testid="${id}"]`);

/** Text of each element with that testid (via `textContent`: `getText` returns "" for elements with `truncate`). */
export const textsOf = (testId: string): Promise<string[]> =>
	// In one go: element by element, a list that repaints meanwhile loses some.
	browser.execute((id) => [...document.querySelectorAll(`[data-testid="${id}"]`)].map((e) => (e.textContent ?? '').trim()), testId);

/** Waits until the element's `textContent` is `expected` (for elements with `truncate`). */
export async function expectTextContent(testId: string, expected: string): Promise<void> {
	await browser.waitUntil(async () => {
		const el = byTestId(testId);
		return (await el.isExisting()) && String(await el.getProperty('textContent')).trim() === expected;
	}, { timeoutMsg: `[data-testid="${testId}"] never had text "${expected}"` });
}

/**
 * Sets `value` on a field and fires `input` as the user would, without
 * typing: the way to empty a field (WebKitWebDriver rejects `setValue('')`).
 */
export async function fillInput(testId: string, value: string): Promise<void> {
	// Like WebDriver commands, wait for the field to exist (e.g. while the drawer loads).
	await byTestId(testId).waitForExist();
	await browser.execute(
		(id, v) => {
			const el = document.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
			if (el === null) throw new Error(`no input ${id}`);
			el.value = v;
			el.dispatchEvent(new Event('input', { bubbles: true }));
		},
		testId,
		value
	);
}

/**
 * Changes a field that saves on blur (`change`) the way a user typing and
 * moving on would: a single `change` with the final value. WebDriver's
 * `setValue` clears the field first and fires an intermediate `change` with
 * it empty. With `scope`, the field is looked up inside that element.
 */
export async function commitInput(testId: string, value: string, scope: WebdriverIO.Element | null = null): Promise<void> {
	const lazy = scope === null ? byTestId(testId) : scope.$(`[data-testid="${testId}"]`);
	await lazy.waitForExist();
	const el = await lazy;
	await browser.execute(
		(input, v) => {
			const field = input as unknown as HTMLInputElement;
			field.value = v;
			field.dispatchEvent(new Event('input', { bubbles: true }));
			field.dispatchEvent(new Event('change', { bubbles: true }));
		},
		el,
		value
	);
}

/**
 * Drags `source` onto `target` (CSS selectors) with WebDriver's mouse: press,
 * move a few pixels, go to the target and release. These are real pointer
 * events, the same ones a user produces.
 */
export async function dragTo(source: string, target: string): Promise<void> {
	const from = await browser.$(source);
	const to = await browser.$(target);
	await from.waitForExist();
	await to.waitForExist();
	await browser
		.action('pointer', { parameters: { pointerType: 'mouse' } })
		.move({ origin: from })
		.down({ button: 0 })
		.move({ origin: from, x: 12, y: 8, duration: 100 })
		.move({ origin: to, duration: 300 })
		.up({ button: 0 })
		.perform();
}

/**
 * Picks, in the `DatePicker` with `testId`, the day `days` days after today:
 * «Hoy» in the calendar and then › as many times as needed, waiting for each
 * change to show before the next.
 */
export async function pickDayFromToday(testId: string, days: number): Promise<void> {
	const expectValue = async (offset: number) => {
		const d = new Date();
		d.setDate(d.getDate() + offset);
		const pad = (n: number) => String(n).padStart(2, '0');
		const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
		await browser.waitUntil(async () => (await byTestId(testId).getAttribute('data-value')) === iso, { timeoutMsg: `${testId} never showed ${iso}` });
	};
	await byTestId(`${testId}-toggle`).click();
	await byTestId(`${testId}-today`).click();
	await expectValue(0);
	for (let i = 1; i <= days; i++) {
		await byTestId(`${testId}-next`).click();
		await expectValue(i);
	}
}

/**
 * Sets an estimate with the `EstimatePicker` whose button is `testId` (inside
 * `scope` if given): opens it and types hours and minutes, then waits for the
 * button to show the saved value.
 */
export async function estimateWith(testId: string, minutes: number, scope: WebdriverIO.Element | null = null): Promise<void> {
	const find = (id: string) => (scope === null ? byTestId(id) : scope.$(`[data-testid="${id}"]`));
	await find(testId).click();
	await find(`${testId}-hours`).setValue(String(Math.floor(minutes / 60)));
	await find(`${testId}-minutes`).setValue(String(minutes % 60));
	await find(`${testId}-apply`).click();
	await browser.waitUntil(async () => (await find(testId).getAttribute('data-minutes')) === String(minutes), {
		timeoutMsg: `${testId} never showed ${minutes} minutes`
	});
}

/** Removes focus from any field or button so single keys arrive as shortcuts. */
export async function blur(): Promise<void> {
	await browser.execute(() => (document.activeElement as HTMLElement | null)?.blur());
}

/** Read-only query on this spec's app SQLite database (`NEXUS_DATA_DIR/nexus.db`). */
export function queryAppDatabase(sql: string): Record<string, unknown>[] {
	const dir = process.env['NEXUS_DATA_DIR'];
	if (dir === undefined) throw new Error('NEXUS_DATA_DIR not set: run the spec through wdio.conf.ts');
	const db = new DatabaseSync(join(dir, 'nexus.db'), { readOnly: true });
	try {
		return db.prepare(sql).all() as Record<string, unknown>[];
	} finally {
		db.close();
	}
}


/** Calls a Rust command from the webview (for what has no button: the system tray). */
export async function invokeTauri<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
	return browser.execute(
		(cmd, a) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke(cmd, a),
		command,
		args
	) as Promise<T>;
}

/** Desktop notifications shown so far, as `[title, body]`. */
export const desktopNotifications = (): [string, string][] => notificationLog().map(([title, body]) => [title, body]);

/** Clicks the last one: what Rust does when the desktop reports the click. */
export async function clickNotification(): Promise<void> {
	await trayMenu(notificationLog().at(-1)![2]);
}

function notificationLog(): [title: string, body: string, onclick: string][] {
	const log = join(process.env['NEXUS_DATA_DIR']!, 'notifications.log');
	return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as [string, string, string]) : [];
}

/** What the system tray shows: the text next to the icon and the menu lines. */
export interface TraySnapshot {
	readonly title: string | null;
	readonly entries: readonly { readonly id: string | null; readonly label: string; readonly enabled: boolean }[];
}

export const traySnapshot = () => invokeTauri<TraySnapshot>('tray_snapshot');

/** Picks a tray menu entry as if clicked (WebDriver can't click the native menu). */
export async function trayMenu(id: string): Promise<void> {
	await browser.execute(
		(item) => {
			void (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke('tray_activate', { id: item });
		},
		id
	);
}

/** Waits until `condition` holds, without WebDriver (whose session dies when the app quits). */
export async function eventually(condition: () => boolean, message: string, timeoutMs = 10_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (condition()) return;
		await new Promise((r) => setTimeout(r, 100));
	}
	throw new Error(message);
}

/** How long the system will tell the app there has been no mouse or keyboard input (Rust reads it from `NEXUS_IDLE_FILE`). */
export function setSystemIdle(ms: number): void {
	const dir = process.env['NEXUS_DATA_DIR'];
	if (dir === undefined) throw new Error('NEXUS_DATA_DIR not set: run the spec through wdio.conf.ts');
	writeFileSync(join(dir, 'idle-ms'), String(ms));
}

/** From the drawer to full screen. A click while the drawer is still sliding in is lost, so it retries. */
export async function expandDrawer(): Promise<void> {
	const expanded = async () => new URL(await browser.getUrl()).pathname.startsWith('/tasks/');
	await browser.waitUntil(
		async () => {
			if (await expanded()) return true;
			const button = byTestId('drawer-expand');
			if (await button.isExisting()) await button.click();
			await browser.pause(300);
			return expanded();
		},
		{ timeout: 15_000, interval: 300, timeoutMsg: 'the detail never went full screen' }
	);
}

/** In the detail, expands «Imputar tiempo» (its forms start collapsed) unless it already is. */
export async function openTimeLog(): Promise<void> {
	if (!(await byTestId('quick-log').isExisting())) await byTestId('detail-log-toggle').click();
	await byTestId('quick-log').waitForDisplayed();
}

/**
 * Clicks a row action that only shows on hover (redesign 1.1: «+ día»,
 * «Quitar del plan», «Imputar tiempo») by hovering its row first. Without
 * `row`, the first action with that `testId`.
 */
export async function clickRowAction(testId: string, row?: WebdriverIO.Element): Promise<void> {
	const target = row === undefined ? await byTestId(testId) : await row.$(`[data-testid="${testId}"]`);
	await target.waitForExist();
	const li = await target.$('./ancestor::li[1]');
	await li.scrollIntoView({ block: 'center' });
	await li.moveTo();
	await target.waitForDisplayed();
	await target.click();
}

/** Logs time from the row menu: 15, 30 or 60 with their options; any other amount typed in («20», «1h30»). */
export async function logOnRow(row: WebdriverIO.Element, minutes: number | string): Promise<void> {
	await clickRowAction('task-log', row);
	await byTestId('task-log-menu').waitForDisplayed();
	if (typeof minutes === 'number' && [15, 30, 60].includes(minutes)) {
		await browser.$(`[data-testid="task-log-option"][data-minutes="${minutes}"]`).click();
	} else {
		await byTestId('task-log-other').click();
		await byTestId('task-log-minutes').setValue(String(minutes));
		await browser.keys(KEY.enter);
	}
	await byTestId('task-log-menu').waitForExist({ reverse: true });
}

/**
 * What the system clipboard holds: pasted with a real Ctrl+V into a temporary
 * field (the webview doesn't let scripts read it without a user gesture).
 */
export async function readClipboard(): Promise<string> {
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
