import type { DomainEvent } from '#core/shared/domain-event';
import type { IdGeneratorPort } from '#core/shared/id-generator';
import type { SqlStatement } from './sql-database';

/**
 * Writes an aggregate's events to `domain_events` in the same batch as the
 * aggregate itself: if the write fails, the event is not kept either. Today it
 * is an audit log; in Phase 3 it will feed delta sync.
 */
export class DomainEventLog {
	constructor(
		private readonly ids: IdGeneratorPort,
		private readonly deviceId: string
	) {}

	statements(events: readonly DomainEvent[]): SqlStatement[] {
		return events.map((event) => ({
			sql: `INSERT INTO domain_events (event_id, aggregate_type, aggregate_id, event_type, payload, occurred_at, device_id)
			      VALUES (?, ?, ?, ?, ?, ?, ?)`,
			params: [
				this.ids.next(),
				event.aggregateType,
				event.aggregateId,
				event.type,
				JSON.stringify(event.payload),
				event.occurredAt.epochMs,
				this.deviceId
			]
		}));
	}
}
