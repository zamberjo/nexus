import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { DailyCapacity } from '../../domain/planning/daily-capacity';
import type { AutoScheduleConfig } from '../../domain/planning/daily-auto-schedule-policy';

/** Preferencias de planificación del usuario (en `app_settings` en el escritorio). */
export interface PlanningSettingsPort {
	/** Capacidad con la que se abre el plan de un día nuevo. */
	defaultCapacity(): AsyncResult<DailyCapacity, StorageError>;
	autoScheduleConfig(): AsyncResult<AutoScheduleConfig, StorageError>;
}
