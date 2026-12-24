import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { DailyCapacity } from '../../domain/planning/daily-capacity';
import type { AutoScheduleConfig } from '../../domain/planning/daily-auto-schedule-policy';

/** User planning preferences (`app_settings` on desktop). */
export interface PlanningSettingsPort {
	/** Capacity a new day's plan opens with. */
	defaultCapacity(): AsyncResult<DailyCapacity, StorageError>;
	autoScheduleConfig(): AsyncResult<AutoScheduleConfig, StorageError>;
	saveAutoScheduleConfig(config: AutoScheduleConfig): AsyncResult<void, StorageError>;
}
