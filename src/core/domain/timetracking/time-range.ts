import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import { ValueObject } from '../../shared/value-object';

/** Intervalo cerrado `[start, end]` con `end >= start`. */
export class TimeRange extends ValueObject<{ start: Instant; end: Instant }> {
	private constructor(start: Instant, end: Instant) {
		super({ start, end });
	}

	static between(start: Instant, end: Instant): Result<TimeRange, ValidationError> {
		if (end.isBefore(start)) {
			return err(new ValidationError('timeRange', `end (${end.toIso()}) is before start (${start.toIso()})`));
		}
		return ok(new TimeRange(start, end));
	}

	get start(): Instant {
		return this.props.start;
	}

	get end(): Instant {
		return this.props.end;
	}

	get durationMs(): number {
		return this.end.msSince(this.start);
	}

	/** Solape estricto: dos rangos que solo se tocan en un extremo no se solapan. */
	overlaps(other: TimeRange): boolean {
		return this.start.isBefore(other.end) && other.start.isBefore(this.end);
	}
}
