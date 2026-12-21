import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'svelte/compiler';

/**
 * Every visible string in a component goes through the message catalog
 * (`t` from src/ui/i18n). This walks each .svelte file's template and lists
 * literal text and literal values of attributes people read or hear.
 */
const ROOTS = ['src/ui', 'src/routes'];
const READ_ATTRIBUTES = new Set(['data-tip', 'aria-label', 'placeholder', 'title', 'alt', 'label', 'aria-description']);
const LETTERS = /\p{L}{2,}/u;

/** Components not migrated yet. The list only shrinks; empty means done. */
const PENDING = new Set<string>([
	'src/routes/+layout.svelte',
	'src/routes/+page.svelte',
	'src/routes/estimate/+page.svelte',
	'src/routes/github/+page.svelte',
	'src/routes/inbox/+page.svelte',
	'src/routes/kanban/+page.svelte',
	'src/routes/settings/+layout.svelte',
	'src/routes/settings/[section]/+page.svelte',
	'src/routes/tasks/[id]/+page.svelte',
	'src/ui/components/ColumnChip.svelte',
	'src/ui/components/CommandPalette.svelte',
	'src/ui/components/DatePicker.svelte',
	'src/ui/components/DensitySettings.svelte',
	'src/ui/components/DensityToggle.svelte',
	'src/ui/components/EstimatePicker.svelte',
	'src/ui/components/GitHubAccountSettings.svelte',
	'src/ui/components/GitHubInboxSettings.svelte',
	'src/ui/components/GitHubItemDrawer.svelte',
	'src/ui/components/GitHubProjects.svelte',
	'src/ui/components/IdlePrompt.svelte',
	'src/ui/components/PlanAdd.svelte',
	'src/ui/components/PrBadge.svelte',
	'src/ui/components/PreferencesSettings.svelte',
	'src/ui/components/PriorityGlyph.svelte',
	'src/ui/components/ProjectImportFilter.svelte',
	'src/ui/components/ProjectWorkflow.svelte',
	'src/ui/components/ResetData.svelte',
	'src/ui/components/SavedSearchView.svelte',
	'src/ui/components/ShortcutsHelp.svelte',
	'src/ui/components/SyncErrorBanner.svelte',
	'src/ui/components/TaskDetail.svelte',
	'src/ui/components/TaskDrawer.svelte',
	'src/ui/components/TaskRow.svelte',
	'src/ui/components/TimerBar.svelte',
	'src/ui/components/Toaster.svelte',
]);

function svelteFiles(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) return svelteFiles(path);
		return path.endsWith('.svelte') ? [path] : [];
	});
}

interface Node {
	readonly type: string;
	readonly [key: string]: unknown;
}

function hardcodedText(source: string): string[] {
	const found: string[] = [];
	const visit = (value: unknown, inAttribute: string | null): void => {
		if (Array.isArray(value)) return value.forEach((v) => visit(v, inAttribute));
		if (value === null || typeof value !== 'object') return;
		const node = value as Node;
		if (node.type === 'Text') {
			const text = String(node['data']).trim();
			if (LETTERS.test(text) && (inAttribute === null || READ_ATTRIBUTES.has(inAttribute))) found.push(inAttribute === null ? text : `${inAttribute}="${text}"`);
			return;
		}
		if (node.type === 'Attribute') return visit(node['value'], String(node['name']));
		if (node.type === 'StyleSheet' || node.type === 'Script' || node.type === 'ExpressionTag') return;
		for (const [key, child] of Object.entries(node)) {
			if (key !== 'type' && key !== 'start' && key !== 'end') visit(child, inAttribute);
		}
	};
	visit(parse(source, { modern: true }).fragment, null);
	return found;
}

describe('UI text comes from the message catalog', () => {
	const files = ROOTS.flatMap(svelteFiles).map((f) => relative(process.cwd(), f));

	it('no component writes visible text by hand', () => {
		const offenders = files
			.filter((f) => !PENDING.has(f))
			.map((f) => ({ file: f, text: hardcodedText(readFileSync(f, 'utf8')) }))
			.filter((o) => o.text.length > 0);
		expect(offenders).toEqual([]);
	});

	it('the pending list only names components that still need it', () => {
		const done = [...PENDING].filter((f) => hardcodedText(readFileSync(f, 'utf8')).length === 0);
		expect(done).toEqual([]);
	});
});
