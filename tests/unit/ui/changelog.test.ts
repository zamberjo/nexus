import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseChangelog } from '../../../src/ui/changelog';

describe('What a version brings, from the changelog', () => {
	it('groups the changes and only counts the dependency updates', () => {
		const text = '## v0.2.0 (2026-12-30)\n\n### Feat\n\n- **planning**: add a week (#18)\n- plain\n\n### Fix\n\n- update rust crate ureq to v3.6.1 (#60)\n- pin dependencies (#2)\n- **ui**: update the row (#3)\n\n## v0.1.0 (2026-11-24)\n\n### Fix\n\n- update svelte monorepo (#4)\n';
		expect(parseChangelog(text)).toEqual([
			{
				version: '0.2.0',
				date: '2026-12-30',
				groups: [
					{ kind: 'feat', entries: [{ scope: 'planning', text: 'add a week (#18)' }, { scope: null, text: 'plain' }] },
					{ kind: 'fix', entries: [{ scope: 'ui', text: 'update the row (#3)' }] }
				],
				dependencies: 2
			},
			{ version: '0.1.0', date: '2026-11-24', groups: [], dependencies: 1 }
		]);
	});

	it("the repository's changelog has the version being built", () => {
		const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
		expect(parseChangelog(readFileSync('CHANGELOG.md', 'utf8')).map((v) => v.version)).toContain(version);
	});
});
