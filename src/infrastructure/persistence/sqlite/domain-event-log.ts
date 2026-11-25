import type { DomainEvent } from '#core/shared/domain-event';
import type { IdGeneratorPort } from '#core/shared/id-generator';
import type { SqlStatement } from './sql-database';

/**
 * Escribe los eventos de un agregado en `domain_events` dentro del mismo lote
 * que el propio agregado: si la escritura falla, tampoco queda el evento.
 * Hoy sirve de auditoría; en la Fase 3 será la fuente del delta-sync.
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
