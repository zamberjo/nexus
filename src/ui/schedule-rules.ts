import type { AutoScheduleConfig } from '#core/domain/planning/daily-auto-schedule-policy';
import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';

export type ColumnRule = 'first' | 'normal' | 'never';
export interface RuledColumn {
	readonly name: string;
	readonly rule: ColumnRule;
}

type ColumnRules = Pick<AutoScheduleConfig, 'preferredColumns' | 'excludedColumns'>;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Columns of the followed Projects with their rule: the preferred ones first, in order. */
export function ruledColumns(rules: ColumnRules, projects: readonly GitHubProjectConfig[]): readonly RuledColumn[] {
	const names: string[] = [];
	for (const column of projects.flatMap((p) => p.columns)) if (!names.some((n) => same(n, column.name))) names.push(column.name);
	const known = (list: readonly string[]) => list.flatMap((stored) => names.find((n) => same(n, stored)) ?? []);
	const first = known(rules.preferredColumns);
	const never = known(rules.excludedColumns);
	return [
		...first.map((name) => ({ name, rule: 'first' as const })),
		...names.filter((n) => !first.includes(n)).map((name) => ({ name, rule: never.includes(name) ? ('never' as const) : ('normal' as const) }))
	];
}

export function withRule(columns: readonly RuledColumn[], name: string, rule: ColumnRule): readonly RuledColumn[] {
	const changed = columns.map((c) => (c.name === name ? { name, rule } : c));
	return [...changed.filter((c) => c.rule === 'first' && c.name !== name), ...changed.filter((c) => c.rule === 'first' && c.name === name), ...changed.filter((c) => c.rule !== 'first')];
}

export function movedUp(columns: readonly RuledColumn[], name: string): readonly RuledColumn[] {
	const index = columns.findIndex((c) => c.name === name);
	if (index <= 0) return columns;
	const next = [...columns];
	[next[index - 1], next[index]] = [next[index]!, next[index - 1]!];
	return next;
}

/** What to store. Rules for columns no Project has now are kept: the Project may be added later. */
export function toRules(columns: readonly RuledColumn[], stored: ColumnRules): ColumnRules {
	const unlisted = (list: readonly string[]) => list.filter((name) => !columns.some((c) => same(c.name, name)));
	const namesWith = (rule: ColumnRule) => columns.filter((c) => c.rule === rule).map((c) => c.name);
	return {
		preferredColumns: [...namesWith('first'), ...unlisted(stored.preferredColumns)],
		excludedColumns: [...namesWith('never'), ...unlisted(stored.excludedColumns)]
	};
}
