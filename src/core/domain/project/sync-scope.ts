import { combineAll, err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';
import { RepositoryRef } from '../task/github-refs';

const MAX_ENTRIES = 20;

/**
 * What this installation brings from GitHub: only what belongs to these
 * organizations or people (`OCA`) and repositories (`OCA/web`). With none,
 * everything the token can see.
 */
export class SyncScope extends ValueObject<{ entries: readonly string[] }> {
	static readonly EVERYTHING = new SyncScope([]);

	private constructor(entries: readonly string[]) {
		super({ entries });
	}

	static of(texts: readonly string[]): Result<SyncScope, ValidationError> {
		return combineAll(texts.map(parseEntry)).andThen((parsed) => {
			const seen = new Set<string>();
			const unique = parsed.filter((e) => !seen.has(e.toLowerCase()) && seen.add(e.toLowerCase()));
			// A repository adds nothing once its whole owner is in.
			const entries = unique.filter((e) => !e.includes('/') || !seen.has(ownerOf(e).toLowerCase()));
			if (entries.length > MAX_ENTRIES) return err(new ValidationError('scope', `cannot have more than ${MAX_ENTRIES} entries`));
			return ok(new SyncScope(entries));
		});
	}

	get entries(): readonly string[] {
		return this.props.entries;
	}

	/** Whether a repository (`owner/name`) is in. */
	includes(repository: string): boolean {
		return this.entries.length === 0 || this.entries.some((e) => same(e, repository) || same(e, ownerOf(repository)));
	}

	/** Whether anything of this organization or person can be in. */
	includesOwner(login: string): boolean {
		return this.entries.length === 0 || this.entries.some((e) => same(ownerOf(e), login));
	}

	/** Qualifiers for a GitHub search, which adds up several of these; empty for everything. */
	get searchQualifiers(): string {
		return this.entries.map((e) => (e.includes('/') ? ` repo:${e}` : ` user:${e}`)).join('');
	}
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const ownerOf = (entry: string) => entry.split('/')[0]!;

/** Accepts what one would type or paste: `OCA`, `@octocat`, `OCA/web` or its GitHub address. */
function parseEntry(text: string): Result<string, ValidationError> {
	const entry = text
		.trim()
		.replace(/^(https?:\/\/)?(www\.)?github\.com\/(orgs\/)?/i, '')
		.replace(/^@/, '')
		.replace(/\/+$/, '');
	return entry.includes('/') ? RepositoryRef.parse(entry).map((r) => r.slug) : RepositoryRef.of(entry, 'any').map((r) => r.owner);
}
