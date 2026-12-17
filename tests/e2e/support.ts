import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { $, browser, expect } from '@wdio/globals';
import type { FakeGitHub } from '../support/fake-github';

/** GitHub falso de este spec (lo arranca `wdio.conf.ts` y la app apunta a él). */
export function fakeGitHub(): FakeGitHub {
	const github = (globalThis as { nexusFakeGitHub?: FakeGitHub }).nexusFakeGitHub;
	if (github === undefined) throw new Error('fake GitHub not started: run the spec through wdio.conf.ts');
	return github;
}

/** URLs que la app ha pedido abrir en el navegador del sistema (Rust las apunta en `NEXUS_BROWSER_LOG`). */
export function openedInBrowser(): string[] {
	const dir = process.env['NEXUS_DATA_DIR'];
	if (dir === undefined) throw new Error('NEXUS_DATA_DIR not set: run the spec through wdio.conf.ts');
	const log = join(dir, 'browser.log');
	return existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l !== '') : [];
}

/** Elemento por `data-testid`. */
export const byTestId = (id: string) => $(`[data-testid="${id}"]`);

/** Operaciones que lanza una sincronización (automática o manual): relee las columnas, descarga y sube. */
const SYNC_OPERATIONS = new Set(['ProjectFields', 'ProjectItems', 'ItemDetails', 'SetItemNumber', 'SetItemSingleSelect', 'ClearItemField']);
/** El Inbox de GitHub también se refresca solo al arrancar: sus lecturas tampoco cuentan. */
const INBOX_OPERATIONS = new Set(['InboxSearch', 'RepositoryReleases', 'GET /notifications']);

/** Peticiones a GitHub desde `from` que no son de sincronización ni del Inbox (p. ej. volver a pedir el viewer). */
export function nonSyncRequestsSince(from: number) {
	return fakeGitHub()
		.requests.slice(from)
		.filter((r) => !SYNC_OPERATIONS.has(r.operation ?? '') && !INBOX_OPERATIONS.has(r.operation ?? ''));
}

/**
 * Espera a que Hoy haya cargado: su línea de estado (solo para lectores de
 * pantalla, por eso se lee su `textContent`) ya dice "hoy …".
 */
export async function appReady(): Promise<void> {
	await browser.waitUntil(async () => String(await byTestId('db-status').getProperty('textContent')).startsWith('hoy '), {
		timeoutMsg: 'the Today view never loaded'
	});
}

/**
 * Va a Ajustes desde la pantalla principal. Antes espera a que esta haya
 * cargado (la línea de estado ya dice "hoy …"): un clic mientras SvelteKit
 * aún arranca su enrutador se pierde, y al abrir la app también arranca la
 * sincronización automática, que lo retrasa.
 */
/** Subpáginas de Ajustes (rediseño 1.1), en el orden de sus atajos 1–6. */
export type SettingsSection = 'apariencia' | 'preferencias' | 'cuenta' | 'projects' | 'inbox' | 'datos';

/**
 * Abre Ajustes en la subpágina `section`. Con la máquina cargada, un clic
 * puede perderse (un aviso que se va, el enrutador ocupado): se repite.
 */
export async function openSettings(section: SettingsSection = 'apariencia'): Promise<void> {
	// Recién arrancada, la app pierde los clics hasta que Hoy ha cargado.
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
 * Va a Ajustes › Cuenta y conecta la cuenta con `token` (que el spec habrá
 * aceptado en el GitHub falso), y acaba en Ajustes › Projects, el paso
 * siguiente. Espera a que el formulario se vea antes de escribir.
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

/** Recarga la webview: la app vuelve a leer todo de SQLite y del llavero. */
export async function reloadApp(): Promise<void> {
	await browser.refresh();
}

/** Teclas especiales de WebDriver para `browser.keys` (los modificadores se sueltan al final de la llamada). */
export const KEY = {
	ctrl: '',
	alt: '',
	tab: '',
	enter: '',
	escape: '',
	arrowLeft: '',
	arrowUp: '',
	arrowRight: '',
	arrowDown: '',
	backspace: ''
} as const;

/** Todos los elementos con ese `data-testid`. */
export const allByTestId = (id: string) => browser.$$(`[data-testid="${id}"]`);

/** Texto de cada elemento con ese testid (con `textContent`: `getText` devuelve "" en elementos con `truncate`). */
export const textsOf = (testId: string) => allByTestId(testId).map(async (e) => String(await e.getProperty('textContent')).trim());

/** Espera a que el `textContent` del elemento sea `expected` (para elementos con `truncate`). */
export async function expectTextContent(testId: string, expected: string): Promise<void> {
	await browser.waitUntil(async () => {
		const el = byTestId(testId);
		return (await el.isExisting()) && String(await el.getProperty('textContent')).trim() === expected;
	}, { timeoutMsg: `[data-testid="${testId}"] never had text "${expected}"` });
}

/**
 * Escribe `value` en un campo y lanza `input` como haría el usuario, sin
 * teclear: para vaciar un campo (WebKitWebDriver no acepta `setValue('')`).
 */
export async function fillInput(testId: string, value: string): Promise<void> {
	// Como los comandos de WebDriver, espera a que el campo exista (p. ej. mientras el drawer carga).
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
 * Cambia un campo que se guarda al salir (`change`), como haría el usuario al
 * escribir y pasar al siguiente: un único `change` con el valor final.
 * `setValue` de WebDriver vacía antes el campo y dispara un `change` intermedio
 * con el campo vacío. Si se pasa `scope`, busca el campo dentro de ese elemento.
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
 * Arrastra el elemento `source` hasta `target` (selectores CSS) con el ratón
 * de WebDriver: pulsar, mover unos píxeles, ir al destino y soltar. Son
 * eventos de puntero reales, los mismos que genera el usuario.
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
 * Elige en un `DatePicker` (por su `testId`) el día que está `days` días
 * después de hoy: «Hoy» en el calendario y luego › las veces que haga falta,
 * esperando a que cada cambio se vea antes del siguiente.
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
 * Pone una estimación con el selector (`EstimatePicker`) cuyo botón tiene
 * `testId`, dentro de `scope` si se pasa: abre el selector y teclea horas y
 * minutos. Espera a que el botón enseñe el valor guardado.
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

/** Quita el foco de cualquier campo o botón, para que las teclas sueltas lleguen como atajos. */
export async function blur(): Promise<void> {
	await browser.execute(() => (document.activeElement as HTMLElement | null)?.blur());
}

/** Consulta de solo lectura a la base de datos SQLite de la app de este spec (`NEXUS_DATA_DIR/nexus.db`). */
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


/** Llama a un comando de Rust desde la webview (para lo que no tiene botón: la bandeja del sistema). */
export async function invokeTauri<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
	return browser.execute(
		(cmd, a) => (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke(cmd, a),
		command,
		args
	) as Promise<T>;
}

/** Lo que enseña la bandeja del sistema: el texto junto al icono y las líneas del menú. */
export interface TraySnapshot {
	readonly title: string | null;
	readonly entries: readonly { readonly id: string | null; readonly label: string; readonly enabled: boolean }[];
}

export const traySnapshot = () => invokeTauri<TraySnapshot>('tray_snapshot');

/** Elige una opción del menú de la bandeja, como si se pulsara (el menú nativo no se puede pulsar con WebDriver). */
export async function trayMenu(id: string): Promise<void> {
	await browser.execute(
		(item) => {
			void (window as unknown as { __TAURI_INTERNALS__: { invoke: (c: string, a: unknown) => Promise<unknown> } }).__TAURI_INTERNALS__.invoke('tray_activate', { id: item });
		},
		id
	);
}

/** Espera (sin WebDriver, que muere al cerrar la app) a que `condition` se cumpla. */
export async function eventually(condition: () => boolean, message: string, timeoutMs = 10_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (condition()) return;
		await new Promise((r) => setTimeout(r, 100));
	}
	throw new Error(message);
}

/** Lo que el sistema dirá a la app que lleva sin ratón ni teclado (Rust lo lee de `NEXUS_IDLE_FILE`). */
export function setSystemIdle(ms: number): void {
	const dir = process.env['NEXUS_DATA_DIR'];
	if (dir === undefined) throw new Error('NEXUS_DATA_DIR not set: run the spec through wdio.conf.ts');
	writeFileSync(join(dir, 'idle-ms'), String(ms));
}

/** En el detalle, despliega «Imputar tiempo» (los formularios están plegados) si no lo está ya. */
export async function openTimeLog(): Promise<void> {
	if (!(await byTestId('quick-log').isExisting())) await byTestId('detail-log-toggle').click();
	await byTestId('quick-log').waitForDisplayed();
}

/**
 * Pulsa una acción de fila que solo se ve en hover (rediseño 1.1: «+ día»,
 * «Quitar del plan», «Imputar tiempo»): pasa antes el ratón por su fila. Sin
 * `row`, la primera acción con ese `testId`.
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

/** Imputa tiempo desde el menú de la fila: 15, 30 o 60 con sus opciones; otra cantidad, escrita («20», «1h30»). */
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
