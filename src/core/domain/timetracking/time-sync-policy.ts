import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TimeEntry } from './time-entry';

export type RoundingMode = 'up' | 'nearest' | 'down';
/** Unit of the numeric GitHub Projects v2 custom field that receives logged time. */
export type TimeFieldUnit = 'minutes' | 'hours';

export interface TimeSyncPolicyConfig {
	/** Rounding granularity (1 = no rounding). */
	readonly roundingIncrementMinutes: number;
	readonly roundingMode: RoundingMode;
	/** Minimum change (in minutes, after rounding) worth uploading. */
	readonly minimumDeltaMinutes: number;
	readonly fieldUnit: TimeFieldUnit;
	/** If `false`, nothing is uploaded while a timer runs on the task. */
	readonly pushWhileRunning: boolean;
}

export type SyncSkipReason = 'timer_running' | 'nothing_tracked' | 'unchanged' | 'below_minimum_delta';

export type TimeSyncDecision =
	| { readonly kind: 'push'; readonly roundedMinutes: number; readonly fieldValue: number }
	| { readonly kind: 'skip'; readonly reason: SyncSkipReason; readonly roundedMinutes: number };

export interface TimeSyncInput {
	/** Every entry of ONE task. */
	readonly entries: readonly TimeEntry[];
	readonly now: Instant;
	/** Last value successfully written to the custom field; `null` if never synced. */
	readonly lastSyncedFieldValue: number | null;
	/**
	 * Minutes the custom field already held when Nexus started following the
	 * issue (logged by hand or from another tool). They are added to Nexus's
	 * time so uploading the total doesn't wipe them.
	 */
	readonly baselineMinutes: number;
}

const MS_PER_MINUTE = 60_000;
/** Decimal precision when writing hours (0.25 h, 1.5 h...). */
const HOURS_DECIMALS = 2;

/**
 * Decides when, and with what value, a task's logged time is uploaded to the
 * GitHub Projects v2 custom field.
 *
 * - Adds up milliseconds and rounds once on the total, so many short sessions
 *   don't lose minutes.
 * - Avoids noise on GitHub: no upload if the change is below
 *   `minimumDeltaMinutes` or while the timer runs (unless configured otherwise).
 * - The value written is the absolute TOTAL, never an increment: uploading it
 *   twice gives the same result (idempotent when retried).
 */
export class TimeSyncPolicy {
	static readonly DEFAULT_CONFIG: TimeSyncPolicyConfig = {
		roundingIncrementMinutes: 15,
		roundingMode: 'nearest',
		minimumDeltaMinutes: 15,
		fieldUnit: 'hours',
		pushWhileRunning: false
	};

	private constructor(readonly config: TimeSyncPolicyConfig) {}

	static create(config: TimeSyncPolicyConfig): Result<TimeSyncPolicy, ValidationError> {
		const { roundingIncrementMinutes: inc, minimumDeltaMinutes: delta } = config;
		if (!Number.isInteger(inc) || inc < 1 || inc > 60) {
			return err(new ValidationError('timeSync.roundingIncrementMinutes', 'must be an integer between 1 and 60'));
		}
		if (!Number.isInteger(delta) || delta < 0) {
			return err(new ValidationError('timeSync.minimumDeltaMinutes', 'must be a non-negative integer'));
		}
		return ok(new TimeSyncPolicy({ ...config }));
	}

	static default(): TimeSyncPolicy {
		return new TimeSyncPolicy(TimeSyncPolicy.DEFAULT_CONFIG);
	}

	/** Minutes worked (not rounded to the increment): adds milliseconds and rounds to the minute at the end. */
	trackedMinutes(entries: readonly TimeEntry[], now: Instant): number {
		const totalMs = entries.reduce((acc, entry) => acc + entry.elapsedMs(now), 0);
		return Math.round(totalMs / MS_PER_MINUTE);
	}

	round(minutes: number): number {
		const inc = this.config.roundingIncrementMinutes;
		const units = minutes / inc;
		const rounded =
			this.config.roundingMode === 'up'
				? Math.ceil(units)
				: this.config.roundingMode === 'down'
					? Math.floor(units)
					: Math.round(units);
		return rounded * inc;
	}

	toFieldValue(minutes: number): number {
		if (this.config.fieldUnit === 'minutes') return minutes;
		const factor = 10 ** HOURS_DECIMALS;
		return Math.round((minutes / 60) * factor) / factor;
	}

	fromFieldValue(value: number): number {
		return this.config.fieldUnit === 'minutes' ? Math.round(value) : Math.round(value * 60);
	}

	decide(input: TimeSyncInput): TimeSyncDecision {
		const trackedRounded = this.round(this.trackedMinutes(input.entries, input.now));
		const roundedMinutes = input.baselineMinutes + trackedRounded;

		if (!this.config.pushWhileRunning && input.entries.some((e) => e.isRunning)) {
			return { kind: 'skip', reason: 'timer_running', roundedMinutes };
		}
		if (input.lastSyncedFieldValue === null && trackedRounded === 0) {
			return { kind: 'skip', reason: 'nothing_tracked', roundedMinutes };
		}
		// With no previous upload, the GitHub field holds the baseline.
		const lastMinutes =
			input.lastSyncedFieldValue === null ? input.baselineMinutes : this.fromFieldValue(input.lastSyncedFieldValue);
		const delta = Math.abs(roundedMinutes - lastMinutes);
		if (input.lastSyncedFieldValue !== null && delta === 0) {
			return { kind: 'skip', reason: 'unchanged', roundedMinutes };
		}
		if (delta < this.config.minimumDeltaMinutes) {
			return { kind: 'skip', reason: 'below_minimum_delta', roundedMinutes };
		}
		return { kind: 'push', roundedMinutes, fieldValue: this.toFieldValue(roundedMinutes) };
	}
}
