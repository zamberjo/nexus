import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

let root: string;
const at = (...path: string[]) => join(root, 'nexus', ...path);
const REGISTRY = ['home', '.cargo', 'registry'];

function write(path: string): void {
	mkdirSync(join(path, '..'), { recursive: true });
	writeFileSync(path, 'x'.repeat(2048));
}

/** `volume`: the cargo registry counts as a mounted volume, as in the devcontainer. */
function run(args: string[], volume = false) {
	const command = (name: string, script: string) => {
		write(join(root, 'bin', name));
		writeFileSync(join(root, 'bin', name), `#!/bin/sh\n${script}\n`);
		chmodSync(join(root, 'bin', name), 0o755);
	};
	command('pnpm', `echo "$@" >> '${join(root, 'pnpm.log')}'`);
	command('mountpoint', volume ? 'exit 0' : 'exit 1');
	return spawnSync('sh', [at('scripts', 'free-space.sh'), ...args], {
		encoding: 'utf8',
		env: { PATH: `${join(root, 'bin')}:${process.env['PATH']}`, HOME: join(root, 'home') }
	});
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'nexus-free-space-'));
	mkdirSync(at('scripts'), { recursive: true });
	cpSync('scripts/free-space.sh', at('scripts', 'free-space.sh'));
	for (const file of ['src-tauri/target/debug/nexus', 'build/index.html', '.svelte-kit/tsconfig.json', 'node_modules/.pnpm/x/index.js', 'src/app.html', 'Nexus.deb']) write(at(file));
	write(join(root, ...REGISTRY, 'cache', 'x.crate'));
	write(join(root, 'elsewhere', 'keep.txt'));
	symlinkSync(join(root, 'elsewhere'), at('src-tauri', 'target', 'link'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('pnpm free-space', () => {
	it('empties what a build writes, keeps the folders, and follows no link', () => {
		const result = run([]);
		expect(result.status).toBe(0);
		expect(readdirSync(at('src-tauri', 'target'))).toEqual([]);
		expect(readdirSync(at('build'))).toEqual([]);
		expect(existsSync(at('node_modules/.pnpm/x/index.js'))).toBe(true);
		expect([at('src/app.html'), at('Nexus.deb'), join(root, 'elsewhere', 'keep.txt')].every(existsSync)).toBe(true);
	});

	it('--all empties the dependencies too, and prunes the pnpm store', () => {
		expect(run(['--all'], true).stdout).toContain('pnpm install');
		expect(readdirSync(at('node_modules'))).toEqual([]);
		expect(readdirSync(join(root, ...REGISTRY))).toEqual([]);
		expect(readFileSync(join(root, 'pnpm.log'), 'utf8')).toBe('store prune\n');
	});

	it("--all keeps cargo's registry when it isn't the devcontainer's volume", () => {
		expect(run(['--all']).stdout).toContain('kept');
		expect(existsSync(join(root, ...REGISTRY, 'cache', 'x.crate'))).toBe(true);
	});

	it('--dry-run and an unknown option delete nothing', () => {
		expect(run(['--all', '--dry-run'], true).stdout).toMatch(/can be freed/);
		expect(run(['--al']).status).toBe(2);
		expect(existsSync(at('src-tauri/target/debug/nexus'))).toBe(true);
		expect(existsSync(at('node_modules/.pnpm/x/index.js'))).toBe(true);
		expect(existsSync(join(root, 'pnpm.log'))).toBe(false);
	});
});
