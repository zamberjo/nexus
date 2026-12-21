import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Dependency rule of the hexagonal architecture:
 * `src/core` is pure TypeScript, portable to web, mobile and server.
 * (Browser and Node globals are guarded by `tsconfig.core.json`, which compiles without `lib: DOM` or `@types/node`.)
 */
const ROOT = join(import.meta.dirname, '../../src/core');
const IMPORT_RE = /^\s*(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/gm;

function filesUnder(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
		entry.isDirectory() ? filesUnder(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : []
	);
}

function importsOf(file: string): string[] {
	return [...readFileSync(file, 'utf8').matchAll(IMPORT_RE)].map((m) => m[1]!);
}

describe('Core dependency rule', () => {
	const files = filesUnder(ROOT);

	it('the core only imports relative modules (no frameworks, Tauri, Node or npm packages)', () => {
		const offenders = files.flatMap((file) =>
			importsOf(file)
				.filter((spec) => !spec.startsWith('.'))
				.map((spec) => `${relative(ROOT, file)} → ${spec}`)
		);
		expect(offenders).toEqual([]);
	});

	it('the domain does not depend on the application layer', () => {
		const offenders = files
			.filter((file) => relative(ROOT, file).startsWith('domain/'))
			.flatMap((file) => importsOf(file).filter((spec) => spec.includes('/application/')).map((spec) => `${relative(ROOT, file)} → ${spec}`));
		expect(offenders).toEqual([]);
	});
});
