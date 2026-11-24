import type { Instant } from './time';

/**
 * Hecho de negocio ya ocurrido, en pasado (`TaskCompleted`, `TimeEntryStopped`).
 *
 * Los eventos se acumulan en la instancia inmutable de la entidad y se
 * publican tras persistir. En la Fase 3 el mismo flujo alimentará un log
 * append-only (`domain_events`) que servirá de base para delta-sync con el
 * servidor self-hosted, por eso el `payload` es serializable (solo primitivos).
 */
export interface DomainEvent<
	Type extends string = string,
	Payload extends Readonly<Record<string, Primitive | readonly Primitive[]>> = Readonly<
		Record<string, Primitive | readonly Primitive[]>
	>
> {
	readonly type: Type;
	readonly aggregateType: string;
	readonly aggregateId: string;
	readonly occurredAt: Instant;
	readonly payload: Payload;
}

export type Primitive = string | number | boolean | null;
