import type { Instant, LocalDate } from './time';

/**
 * The domain never reads `Date.now()` directly, so tests are deterministic
 * and the adapter resolves the user's time zone.
 */
export interface ClockPort {
	now(): Instant;
	/** Current civil date in the user's time zone. */
	today(): LocalDate;
	/** First instant of civil day `date` and first instant of the next day, in the user's time zone. */
	dayBounds(date: LocalDate): { readonly start: Instant; readonly end: Instant };
}
