import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/** App version, ordered by the Semantic Versioning rules (`0.2.0-alpha.9` < `0.2.0-alpha.10` < `0.2.0`). */
export class AppVersion extends ValueObject<{ readonly text: string }> {
	private constructor(
		text: string,
		private readonly numbers: readonly number[],
		private readonly prerelease: readonly string[]
	) {
		super({ text });
	}

	/** Takes a version or its tag (`v0.2.0`). */
	static parse(raw: string): Result<AppVersion, ValidationError> {
		const match = SEMVER.exec(raw.trim());
		if (match === null) return err(new ValidationError('version', `"${raw}" is not a semantic version`));
		const prerelease = match[4]?.split('.') ?? [];
		return ok(new AppVersion(raw.trim().replace(/^v/, ''), match.slice(1, 4).map(Number), prerelease));
	}

	get text(): string {
		return this.props.text;
	}

	isNewerThan(other: AppVersion): boolean {
		return this.compare(other) > 0;
	}

	private compare(other: AppVersion): number {
		for (const [i, n] of this.numbers.entries()) {
			if (n !== other.numbers[i]) return n - other.numbers[i]!;
		}
		// A version without a prerelease comes after all of its prereleases.
		if (this.prerelease.length === 0 || other.prerelease.length === 0) return other.prerelease.length - this.prerelease.length;
		for (const [i, part] of this.prerelease.entries()) {
			const theirs = other.prerelease[i];
			if (theirs === undefined) return 1;
			if (part !== theirs) return comparePart(part, theirs);
		}
		return this.prerelease.length - other.prerelease.length;
	}
}

/** Numeric identifiers compare as numbers and come before the alphanumeric ones. */
function comparePart(a: string, b: string): number {
	const [x, y] = [a, b].map((part) => (/^\d+$/.test(part) ? Number(part) : null)) as [number | null, number | null];
	if (x !== null && y !== null) return x - y;
	if (x !== null || y !== null) return x === null ? 1 : -1;
	return a < b ? -1 : 1;
}
