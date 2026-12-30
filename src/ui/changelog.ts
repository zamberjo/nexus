export type ChangeKind = 'feat' | 'fix' | 'perf' | 'refactor' | 'other';

export interface ChangelogEntry {
	readonly scope: string | null;
	readonly text: string;
}

export interface ChangelogVersion {
	readonly version: string;
	/** `YYYY-MM-DD`. */
	readonly date: string;
	readonly groups: readonly { readonly kind: ChangeKind; readonly entries: readonly ChangelogEntry[] }[];
	/** Dependency updates, which commitizen lists as fixes: only how many. */
	readonly dependencies: number;
}

const KINDS: Readonly<Record<string, ChangeKind>> = { Feat: 'feat', Fix: 'fix', Perf: 'perf', Refactor: 'refactor' };
const DEPENDENCY = /^(update|pin) .*(dependenc|crate|monorepo|digest| to v?\d)/i;

/** Reads the `CHANGELOG.md` commitizen writes: `## vX (date)`, `### Feat` and `- **scope**: text`. */
export function parseChangelog(markdown: string): ChangelogVersion[] {
	const versions: { version: string; date: string; groups: { kind: ChangeKind; entries: ChangelogEntry[] }[]; dependencies: number }[] = [];
	for (const line of markdown.split('\n')) {
		const version = versions.at(-1);
		const heading = /^## v?(\S+) \((\d{4}-\d{2}-\d{2})\)/.exec(line);
		if (heading !== null) versions.push({ version: heading[1]!, date: heading[2]!, groups: [], dependencies: 0 });
		else if (version === undefined) continue;
		else if (line.startsWith('### ')) version.groups.push({ kind: KINDS[line.slice(4).trim()] ?? 'other', entries: [] });
		else if (line.startsWith('- ')) {
			const [, scope, text] = /^- (?:\*\*(.+?)\*\*: )?(.+)$/.exec(line) ?? [];
			if (text === undefined) continue;
			if (scope === undefined && DEPENDENCY.test(text)) version.dependencies++;
			else version.groups.at(-1)?.entries.push({ scope: scope ?? null, text });
		}
	}
	return versions.map((v) => ({ ...v, groups: v.groups.filter((g) => g.entries.length > 0) }));
}
