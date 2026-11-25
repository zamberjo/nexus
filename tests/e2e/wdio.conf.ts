import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Tests e2e sobre la app de escritorio real: WebdriverIO → tauri-driver →
 * WebKitWebDriver → binario de Nexus → SQLite en disco. Sin mocks.
 *
 * Cada fichero de spec corre en su propio worker con su propia app y su propio
 * directorio de datos (`NEXUS_DATA_DIR`), así que empieza con la base de datos
 * vacía. `pnpm test:e2e` compila antes el binario y lo ejecuta bajo Xvfb.
 */
const ROOT = join(import.meta.dirname, '../..');
const DRIVER_PORT = 4444;

let tauriDriver: ChildProcess | null = null;
let dataDir: string | null = null;

export const config: WebdriverIO.Config = {
	runner: 'local',
	hostname: '127.0.0.1',
	port: DRIVER_PORT,
	specs: ['./specs/**/*.e2e.ts'],
	// tauri-driver escucha en un único puerto: un spec cada vez.
	maxInstances: 1,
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
		// El spec lo lee para comprobar qué ha quedado en disco.
		process.env['NEXUS_DATA_DIR'] = dataDir;
		tauriDriver = spawn('tauri-driver', ['--port', String(DRIVER_PORT)], {
			env: { ...process.env, NEXUS_DATA_DIR: dataDir },
			stdio: ['ignore', 'inherit', 'inherit']
		});
		await waitForPort(DRIVER_PORT);
	},

	afterSession: () => {
		tauriDriver?.kill();
		tauriDriver = null;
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
