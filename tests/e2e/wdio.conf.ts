import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeGitHub } from '../support/fake-github';

/**
 * Tests e2e sobre la app de escritorio real: WebdriverIO → tauri-driver →
 * WebKitWebDriver → binario de Nexus → SQLite en disco. Sin mocks.
 *
 * Cada fichero de spec corre en su propio worker con su propia app, su propio
 * directorio de datos (`NEXUS_DATA_DIR`), su propio servicio en el llavero
 * (`NEXUS_KEYRING_SERVICE`) y su propio GitHub falso (`NEXUS_GITHUB_API_URL`),
 * así que empieza desde cero. El spec controla ese GitHub con `fakeGitHub()`
 * (`support.ts`). `pnpm test:e2e` compila antes el binario y lo ejecuta con
 * `run.sh` (D-Bus, gnome-keyring y Xvfb).
 */
const ROOT = join(import.meta.dirname, '../..');
const DRIVER_PORT = 4444;

let tauriDriver: ChildProcess | null = null;
let dataDir: string | null = null;
let github: FakeGitHub | null = null;

export const config: WebdriverIO.Config = {
	runner: 'local',
	hostname: '127.0.0.1',
	port: DRIVER_PORT,
	specs: ['./specs/**/*.e2e.ts'],
	// tauri-driver escucha en un único puerto: un spec cada vez.
	maxInstances: 1,
	// Con la máquina cargada, alguna tanda pierde un clic o un repintado. Un fichero que falla se
	// repite una vez entero (app, base de datos y GitHub nuevos): un fallo de verdad falla las dos.
	specFileRetries: 1,
	capabilities: [
		{
			// @ts-expect-error capability propia de tauri-driver
			'tauri:options': { application: join(ROOT, 'src-tauri/target/debug/nexus') }
		}
	],
	logLevel: 'warn',
	framework: 'mocha',
	reporters: ['spec'],
	mochaOpts: { ui: 'bdd', timeout: 60_000 },
	waitforTimeout: 10_000,

	beforeSession: async () => {
		dataDir = mkdtempSync(join(tmpdir(), 'nexus-e2e-'));
		github = await FakeGitHub.start();
		// El spec corre en este mismo proceso: lee de aquí el directorio y el GitHub falso.
		process.env['NEXUS_DATA_DIR'] = dataDir;
		(globalThis as { nexusFakeGitHub?: FakeGitHub }).nexusFakeGitHub = github;
		tauriDriver = spawn('tauri-driver', ['--port', String(DRIVER_PORT)], {
			env: {
				...process.env,
				NEXUS_DATA_DIR: dataDir,
				NEXUS_GITHUB_API_URL: github.url,
				NEXUS_KEYRING_SERVICE: `dev.nexus.e2e.${process.pid}`,
				// Las URLs que la app abriría en el navegador se apuntan aquí (ver `openedInBrowser`).
				NEXUS_BROWSER_LOG: join(dataDir, 'browser.log'),
				// Inactividad del sistema que ve la app: la escribe el spec con `setSystemIdle` (sin fichero, 0).
				NEXUS_IDLE_FILE: join(dataDir, 'idle-ms'),
				// Xvfb no tiene StatusNotifierWatcher: se hace como si el escritorio enseñara la bandeja.
				NEXUS_TRAY_AVAILABLE: '1'
			},
			stdio: ['ignore', 'inherit', 'inherit']
		});
		await waitForPort(DRIVER_PORT);
	},

	afterSession: async () => {
		tauriDriver?.kill();
		tauriDriver = null;
		await github?.stop();
		github = null;
		if (dataDir !== null) rmSync(dataDir, { recursive: true, force: true });
		dataDir = null;
	}
};

async function waitForPort(port: number, timeoutMs = 10_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const open = await new Promise<boolean>((resolve) => {
			const socket = createConnection({ host: '127.0.0.1', port }, () => {
				socket.end();
				resolve(true);
			});
			socket.on('error', () => resolve(false));
		});
		if (open) return;
		await new Promise((r) => setTimeout(r, 100));
	}
	throw new Error(`tauri-driver did not listen on port ${port} within ${timeoutMs} ms`);
}
