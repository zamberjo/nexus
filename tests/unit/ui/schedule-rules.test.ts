import { describe, expect, it } from 'vitest';
import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
import { movedUp, ruledColumns, toRules, withRule } from '../../../src/ui/schedule-rules';

const project = (...names: string[]) => ({ columns: names.map((name) => ({ name })) }) as unknown as GitHubProjectConfig;
const RULES = { preferredColumns: ['in progress', 'Review'], excludedColumns: ['Done', 'Blocked'] };
const shown = (columns: ReturnType<typeof ruledColumns>) => columns.map((c) => `${c.name} ${c.rule}`);

describe('Rules of each column in Settings', () => {
	const columns = ruledColumns(RULES, [project('Todo', 'In Progress', 'Done'), project('todo', 'Review')]);

	it('lists the columns of every Project once, the preferred ones first', () => {
		expect(shown(columns)).toEqual(['In Progress first', 'Review first', 'Todo normal', 'Done never']);
	});

	it('a column made first goes after the ones that already were, and can be moved up', () => {
		const changed = withRule(columns, 'Done', 'first');
		expect(shown(changed)).toEqual(['In Progress first', 'Review first', 'Done first', 'Todo normal']);
		expect(shown(movedUp(changed, 'Done'))).toEqual(['In Progress first', 'Done first', 'Review first', 'Todo normal']);
		expect(movedUp(changed, 'In Progress')).toBe(changed);
	});

	it('storing keeps the rules of columns no Project has now', () => {
		expect(toRules(withRule(columns, 'Review', 'normal'), RULES)).toEqual({ preferredColumns: ['In Progress'], excludedColumns: ['Done', 'Blocked'] });
		expect(toRules([], RULES)).toEqual(RULES);
	});
});
