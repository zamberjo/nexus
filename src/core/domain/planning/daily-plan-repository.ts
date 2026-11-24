import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { LocalDate } from '../../shared/time';
import type { DailyPlan } from './daily-plan';

export interface DailyPlanRepository {
	create(plan: DailyPlan): AsyncResult<void, StorageError>;
	update(plan: DailyPlan): AsyncResult<void, StorageError | NotFoundError>;
	findByDate(date: LocalDate): AsyncResult<DailyPlan | null, StorageError>;
	/** Plan más reciente anterior a `date` (para calcular tareas arrastradas). */
	findLatestBefore(date: LocalDate): AsyncResult<DailyPlan | null, StorageError>;
}
