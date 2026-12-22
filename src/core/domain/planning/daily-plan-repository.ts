import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { LocalDate } from '../../shared/time';
import type { DailyPlan } from './daily-plan';

export interface DailyPlanRepository {
	create(plan: DailyPlan): AsyncResult<void, StorageError>;
	update(plan: DailyPlan): AsyncResult<void, StorageError | NotFoundError>;
	findByDate(date: LocalDate): AsyncResult<DailyPlan | null, StorageError>;
	/** Plans from `from` to `to`, both included, by date. Days without a plan are not in the list. */
	findBetween(from: LocalDate, to: LocalDate): AsyncResult<readonly DailyPlan[], StorageError>;
	/** Latest plan before `date` (to work out carried-over tasks). */
	findLatestBefore(date: LocalDate): AsyncResult<DailyPlan | null, StorageError>;
}
