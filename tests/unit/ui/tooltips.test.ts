import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The UI's `.svelte` files. */
function svelteFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? svelteFiles(join(dir, e.name)) : e.name.endsWith('.svelte') ? [join(dir, e.name)] : []
	);
}

/** Opening `<button …>` and `<a …>` tags (without cutting at the `>` inside `{…}` expressions). */
function openingTags(source: string): string[] {
	const tags: string[] = [];
	for (const m of source.matchAll(/<(button|a)\b/g)) {
		let depth = 0;
		let i = m.index + m[0].length;
		for (; i < source.length; i++) {
			const c = source[i];
			if (c === '{') depth++;
			else if (c === '}') depth--;
			else if (c === '>' && depth === 0) break;
		}
		tags.push(source.slice(m.index, i + 1));
	}
	return tags;
}

describe('Tooltips', () => {
	it('every button and link explains what it does with data-tip (not title)', () => {
		const missing = svelteFiles('src')
			.flatMap((file) => openingTags(readFileSync(file, 'utf8')).map((tag) => ({ file, tag })))
			.filter(({ tag }) => !/\sdata-tip=/.test(tag))
			.map(({ file, tag }) => `${file}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`);
		expect(missing).toEqual([]);
	});

	it('nobody uses the native title', () => {
		const withTitle = svelteFiles('src').filter((file) => /<(?!title\b)[a-zA-Z][^>]*\stitle=["{]/.test(readFileSync(file, 'utf8')));
		expect(withTitle).toEqual([]);
	});
});
