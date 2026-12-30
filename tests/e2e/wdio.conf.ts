import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FakeGitHub } from '../support/fake-github';

/**
 * e2e tests on the real desktop app: WebdriverIO → tauri-driver →
 * WebKitWebDriver → Nexus binary → SQLite on disk. No mocks.
 *
 * Each spec file runs in its own worker with its own app, data directory
 * (`NEXUS_DATA_DIR`), keychain service (`NEXUS_KEYRING_SERVICE`) and fake
 * GitHub (`NEXUS_GITHUB_API_URL`), so it starts from scratch. The spec drives
 * that GitHub with `fakeGitHub()` (`support.ts`). `pnpm test:e2e` builds the
 * binary first and runs it through `run.sh` (D-Bus, gnome-keyring and Xvfb).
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
	// tauri-driver listens on a single port: one spec at a time.
	maxInstances: 1,
	// On a busy machine a run sometimes loses a click or a repaint. A failing file is retried once
	// in full (fresh app, database and GitHub): a real failure fails both times.
	specFileRetries: 1,
	capabilities: [
		{
			// @ts-expect-error tauri-driver's own capability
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
		// The spec runs in this same process: it reads the directory and the fake GitHub from here.
		process.env['NEXUS_DATA_DIR'] = dataDir;
		(globalThis as { nexusFakeGitHub?: FakeGitHub }).nexusFakeGitHub = github;
		tauriDriver = spawn('tauri-driver', ['--port', String(DRIVER_PORT)], {
			env: {
				...process.env,
				NEXUS_DATA_DIR: dataDir,
				// The interface follows the system language, and the specs read Spanish.
				LC_ALL: 'es_ES.UTF-8',
				NEXUS_GITHUB_API_URL: github.url,
				NEXUS_KEYRING_SERVICE: `dev.nexus.e2e.${process.pid}`,
				// URLs the app would open in the browser are written here (see `openedInBrowser`).
				NEXUS_BROWSER_LOG: join(dataDir, 'browser.log'),
				// The app runs as if installed from the .deb, with a `pkexec` that records what it would run as root.
				NEXUS_PACKAGE: 'deb',
				PATH: `${fakePkexec(dataDir)}:${process.env['PATH']}`,
				NEXUS_NOTIFICATION_LOG: join(dataDir, 'notifications.log'),
				// System idle time the app sees: the spec writes it with `setSystemIdle` (no file means 0).
				NEXUS_IDLE_FILE: join(dataDir, 'idle-ms'),
				// Xvfb has no StatusNotifierWatcher: pretend the desktop shows the tray.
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

/** `pkexec-wait` keeps it busy while it exists; with `pkexec-dismiss` it exits as if the password dialog had been dismissed. */
function fakePkexec(dir: string): string {
	const bin = join(dir, 'bin');
	mkdirSync(bin);
	const script = ['#!/bin/sh', `while [ -e '${dir}/pkexec-wait' ]; do sleep 0.1; done`, `[ -e '${dir}/pkexec-dismiss' ] && exit 126`, `echo "$@" > '${dir}/installer.log'`];
	writeFileSync(join(bin, 'pkexec'), `${script.join('\n')}\n`, { mode: 0o755 });
	return bin;
}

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
