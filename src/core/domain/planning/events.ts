import type { DomainEvent } from '../../shared/domain-event';

export const DAILY_PLAN_AGGREGATE = 'DailyPlan';

export type DailyPlanOpened = DomainEvent<'DailyPlanOpened', { date: string; capacityMinutes: number }>;
export type TaskScheduledForDay = DomainEvent<'TaskScheduledForDay', { date: string; taskId: string; position: number }>;
export type TaskUnscheduledFromDay = DomainEvent<'TaskUnscheduledFromDay', { date: string; taskId: string }>;
export type DailyPlanReordered = DomainEvent<'DailyPlanReordered', { date: string; taskIds: readonly string[] }>;
export type DailyCapacityChanged = DomainEvent<'DailyCapacityChanged', { date: string; capacityMinutes: number }>;

export type DailyPlanEvent =
	| DailyPlanOpened
	| TaskScheduledForDay
	| TaskUnscheduledFromDay
	| DailyPlanReordered
	| DailyCapacityChanged;
