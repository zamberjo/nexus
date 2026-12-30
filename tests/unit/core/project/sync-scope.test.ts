import { describe, expect, it } from 'vitest';
import { SyncScope } from '#core/domain/project/sync-scope';
import { unwrap, unwrapErr } from '../../../support/fixtures';

const scope = (...entries: string[]) => unwrap(SyncScope.of(entries));

describe('What to bring from GitHub', () => {
	it('with no entries, everything', () => {
		expect([SyncScope.EVERYTHING.includes('acme/api'), SyncScope.EVERYTHING.includesOwner('acme'), SyncScope.EVERYTHING.searchQualifiers]).toEqual([true, true, '']);
	});

	it('an organization brings all its repositories, and a repository only itself', () => {
		const some = scope('OCA', 'acme/api');
		expect(['oca/web', 'ACME/API', 'acme/web', 'OCA-fork/web', 'me/side'].map((r) => some.includes(r))).toEqual([true, true, false, false, false]);
		expect(['oca', 'acme', 'me'].map((o) => some.includesOwner(o))).toEqual([true, true, false]);
		expect(some.searchQualifiers).toBe(' user:OCA repo:acme/api');
	});

	it('takes what one pastes, and drops repeated entries and repositories of an owner already in', () => {
		expect(scope(' https://github.com/orgs/OCA/ ', 'github.com/acme/api', '@me', 'oca', 'OCA/web').entries).toEqual(['OCA', 'acme/api', 'me']);
	});

	it('rejects what is neither, and more than 20', () => {
		for (const entry of ['', 'dos palabras', 'a/b/c', 'user:x']) expect(unwrapErr(SyncScope.of([entry])).kind).toBe('ValidationError');
		expect(unwrapErr(SyncScope.of(Array.from({ length: 21 }, (_, i) => `org-${i}`))).field).toBe('scope');
	});
});
