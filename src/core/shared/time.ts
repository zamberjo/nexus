import { err, ok, type Result } from './result';
import { ValidationError } from './errors';
import { ValueObject } from './value-object';

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

/**
 * Absolute point in time (epoch milliseconds, UTC). Replaces `Date`, which is
 * mutable, inside the domain.
 */
export class Instant extends ValueObject<{ epochMs: number }> {
	private constructor(epochMs: number) {
		super({ epochMs });
	}

	static fromEpochMs(epochMs: number): Result<Instant, ValidationError> {
		if (!Number.isSafeInteger(epochMs) || epochMs < 0) {
			return err(new ValidationError('instant', `invalid epoch millis: ${epochMs}`));
		}
		return ok(new Instant(epochMs));
	}

	static fromIso(iso: string): Result<Instant, ValidationError> {
		const ms = Date.parse(iso);
		if (Number.isNaN(ms)) return err(new ValidationError('instant', `invalid ISO date: ${iso}`));
		return Instant.fromEpochMs(ms);
	}

	get epochMs(): number {
		return this.props.epochMs;
	}

	plusMinutes(minutes: number): Instant {
		return new Instant(this.epochMs + Math.round(minutes * MS_PER_MINUTE));
	}

	isBefore(other: Instant): boolean {
		return this.epochMs < other.epochMs;
	}

	isAfter(other: Instant): boolean {
		return this.epochMs > other.epochMs;
	}

	/** Milliseconds from `earlier` to this instant (negative if this one is earlier). */
	msSince(earlier: Instant): number {
		return this.epochMs - earlier.epochMs;
	}

	toIso(): string {
		return new Date(this.epochMs).toISOString();
	}

	override toString(): string {
		return this.toIso();
	}
}

const LOCAL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Civil date with no time or zone (`YYYY-MM-DD`). Identifies a `DailyPlan`'s
 * day as the user sees it, independent of UTC.
 */
export class LocalDate extends ValueObject<{ iso: string }> {
	private constructor(iso: string) {
		super({ iso });
	}

	static parse(iso: string): Result<LocalDate, ValidationError> {
		const match = LOCAL_DATE_RE.exec(iso);
		if (!match) return err(new ValidationError('date', `expected YYYY-MM-DD, got "${iso}"`));
		const [, y, m, d] = match.map(Number) as [number, number, number, number];
		const probe = new Date(Date.UTC(y, m - 1, d));
		if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
			return err(new ValidationError('date', `"${iso}" is not a real calendar date`));
		}
		return ok(new LocalDate(iso));
	}

	get iso(): string {
		return this.props.iso;
	}

	plusDays(days: number): LocalDate {
		const next = new Date(this.toUtcMidnightMs() + days * MS_PER_DAY);
		return new LocalDate(next.toISOString().slice(0, 10));
	}

	/** 0 is Monday. */
	get weekday(): number {
		return (new Date(this.toUtcMidnightMs()).getUTCDay() + 6) % 7;
	}

	/** Lexicographic comparison works because the ISO format has fixed width. */
	isBefore(other: LocalDate): boolean {
		return this.iso < other.iso;
	}

	isAfter(other: LocalDate): boolean {
		return this.iso > other.iso;
	}

	daysUntil(other: LocalDate): number {
		return Math.round((other.toUtcMidnightMs() - this.toUtcMidnightMs()) / MS_PER_DAY);
	}

	override toString(): string {
		return this.iso;
	}

	private toUtcMidnightMs(): number {
		return Date.parse(`${this.iso}T00:00:00Z`);
	}
}
