import { err, type AsyncResult } from '../../shared/result';
import type { StorageError, ValidationError } from '../../shared/errors';
import { parseNullable } from '../../shared/nullable';
import { DailyAutoSchedulePolicy, type AutoScheduleConfig } from '../../domain/planning/daily-auto-schedule-policy';
import { DurationMinutes } from '../../domain/timetracking/duration-minutes';
import type { PlanningSettingsPort } from '../ports/planning-settings';

export class GetScheduleRules {
	constructor(private readonly settings: PlanningSettingsPort) {}

	execute(): AsyncResult<AutoScheduleConfig, StorageError> {
		return this.settings.autoScheduleConfig();
	}
}

export interface ScheduleRulesInput {
	readonly preferredColumns: readonly string[];
	readonly excludedColumns: readonly string[];
	readonly unestimatedFallbackMinutes: number | null;
}

/** Changes which tasks a plan proposal picks, and in what order. */
export class UpdateScheduleRules {
	constructor(private readonly settings: PlanningSettingsPort) {}

	async execute(input: ScheduleRulesInput): AsyncResult<void, ValidationError | StorageError> {
		const policy = parseNullable(input.unestimatedFallbackMinutes, DurationMinutes.of).andThen((unestimatedFallback) =>
			DailyAutoSchedulePolicy.create({ preferredColumns: input.preferredColumns, excludedColumns: input.excludedColumns, unestimatedFallback })
		);
		return policy.isErr() ? err(policy.error) : this.settings.saveAutoScheduleConfig(policy.value.config);
	}
}
