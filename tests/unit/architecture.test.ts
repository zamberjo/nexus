import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regla de dependencia de la arquitectura hexagonal:
 * `src/core` es TypeScript puro, portable a Web/Mobile/servidor.
 * (Los globals de navegador/Node los vigila `tsconfig.core.json`, que compila sin `lib: DOM` ni `@types/node`.)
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

describe('Regla de dependencia del core', () => {
	const files = filesUnder(ROOT);

	it('el core solo importa módulos relativos (sin frameworks, Tauri, Node ni paquetes npm)', () => {
		const offenders = files.flatMap((file) =>
			importsOf(file)
				.filter((spec) => !spec.startsWith('.'))
				.map((spec) => `${relative(ROOT, file)} → ${spec}`)
		);
		expect(offenders).toEqual([]);
	});

	it('el dominio no depende de la capa de aplicación', () => {
		const offenders = files
			.filter((file) => relative(ROOT, file).startsWith('domain/'))
			.flatMap((file) => importsOf(file).filter((spec) => spec.includes('/application/')).map((spec) => `${relative(ROOT, file)} → ${spec}`));
		expect(offenders).toEqual([]);
	});
});
