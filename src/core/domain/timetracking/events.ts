import type { DomainEvent } from '../../shared/domain-event';

export const TIME_ENTRY_AGGREGATE = 'TimeEntry';

export type TimeEntryStarted = DomainEvent<'TimeEntryStarted', { taskId: string; startedAt: number }>;
export type TimeEntryStopped = DomainEvent<'TimeEntryStopped', { taskId: string; startedAt: number; endedAt: number }>;
export type TimeEntryLogged = DomainEvent<'TimeEntryLogged', { taskId: string; startedAt: number; endedAt: number }>;
export type TimeEntryAdjusted = DomainEvent<'TimeEntryAdjusted', { taskId: string; startedAt: number; endedAt: number }>;

export type TimeEntryRemoved = DomainEvent<'TimeEntryRemoved', { taskId: string; startedAt: number; endedAt: number }>;

export type TimeEntryEvent = TimeEntryStarted | TimeEntryStopped | TimeEntryLogged | TimeEntryAdjusted | TimeEntryRemoved;
