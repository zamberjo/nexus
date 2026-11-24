import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';
import { DurationMinutes } from '../timetracking/duration-minutes';

const MAX_MINUTES_PER_DAY = 24 * 60;

/** Horas de trabajo disponibles en un día (presupuesto de tiempo del plan). */
export class DailyCapacity extends ValueObject<{ available: DurationMinutes }> {
	private constructor(available: DurationMinutes) {
		super({ available });
	}

	static of(minutes: number): Result<DailyCapacity, ValidationError> {
		if (minutes > MAX_MINUTES_PER_DAY) {
			return err(new ValidationError('dailyCapacity', 'cannot exceed 24 hours'));
		}
		return DurationMinutes.of(minutes)
			.mapErr((e) => new ValidationError('dailyCapacity', e.message))
			.andThen((d) => ok(new DailyCapacity(d)));
	}

	static ofHours(hours: number): Result<DailyCapacity, ValidationError> {
		return DailyCapacity.of(Math.round(hours * 60));
	}

	get available(): DurationMinutes {
		return this.props.available;
	}

	override toString(): string {
		return this.available.format();
	}
}
