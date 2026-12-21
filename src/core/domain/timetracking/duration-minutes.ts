import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

/** Safety cap: no reasonable estimate or logged time exceeds 1000 h. */
const MAX_MINUTES = 1000 * 60;

/**
 * Whole, non-negative minutes. The unit for estimates, daily capacity and
 * logged time across the domain.
 */
export class DurationMinutes extends ValueObject<{ minutes: number }> {
	static readonly ZERO = new DurationMinutes(0);

	private constructor(minutes: number) {
		super({ minutes });
	}

	static of(minutes: number): Result<DurationMinutes, ValidationError> {
		if (!Number.isInteger(minutes)) {
			return err(new ValidationError('duration', `must be a whole number of minutes, got ${minutes}`));
		}
		if (minutes < 0) return err(new ValidationError('duration', 'cannot be negative'));
		if (minutes > MAX_MINUTES) return err(new ValidationError('duration', `cannot exceed ${MAX_MINUTES} minutes`));
		return ok(new DurationMinutes(minutes));
	}

	static fromHours(hours: number): Result<DurationMinutes, ValidationError> {
		return DurationMinutes.of(Math.round(hours * 60));
	}

	/**
	 * Parses keyboard input: `90`, `90m`, `1.5h`, `1h30m`, `1h 30m`. Meant for
	 * the Command Palette ("estimar 1h30").
	 */
	static parse(input: string): Result<DurationMinutes, ValidationError> {
		const text = input.trim().toLowerCase().replace(/\s+/g, '');
		if (/^\d+$/.test(text)) return DurationMinutes.of(Number(text));
		const match = /^(?:(\d+(?:[.,]\d+)?)h)?(?:(\d+)m?)?$/.exec(text);
		if (!match || (match[1] === undefined && match[2] === undefined)) {
			return err(new ValidationError('duration', `cannot parse "${input}"`));
		}
		const hours = match[1] === undefined ? 0 : Number(match[1].replace(',', '.'));
		const minutes = match[2] === undefined ? 0 : Number(match[2]);
		return DurationMinutes.of(Math.round(hours * 60) + minutes);
	}

	get minutes(): number {
		return this.props.minutes;
	}

	get hours(): number {
		return this.props.minutes / 60;
	}

	isZero(): boolean {
		return this.minutes === 0;
	}

	plus(other: DurationMinutes): Result<DurationMinutes, ValidationError> {
		return DurationMinutes.of(this.minutes + other.minutes);
	}

	/** Subtraction saturating at zero: "what's left" is never negative. */
	minusOrZero(other: DurationMinutes): DurationMinutes {
		return new DurationMinutes(Math.max(0, this.minutes - other.minutes));
	}

	isGreaterThan(other: DurationMinutes): boolean {
		return this.minutes > other.minutes;
	}

	isAtMost(other: DurationMinutes): boolean {
		return this.minutes <= other.minutes;
	}

	/** `0m`, `45m`, `2h`, `1h 30m`. */
	format(): string {
		const h = Math.floor(this.minutes / 60);
		const m = this.minutes % 60;
		if (h === 0) return `${m}m`;
		return m === 0 ? `${h}h` : `${h}h ${m}m`;
	}

	override toString(): string {
		return this.format();
	}
}

/** Sums a list of durations; summing valid durations only fails above the cap. */
export function sumDurations(
	durations: readonly DurationMinutes[]
): Result<DurationMinutes, ValidationError> {
	return DurationMinutes.of(durations.reduce((acc, d) => acc + d.minutes, 0));
}
