import type { Instant } from './time';

/**
 * A business fact that already happened, named in the past tense
 * (`TaskCompleted`, `TimeEntryStopped`).
 *
 * Events accumulate on the immutable entity instance and are published after
 * persisting. In Phase 3 the same flow will feed an append-only log
 * (`domain_events`) used for delta sync with the self-hosted server, which is
 * why `payload` is serializable (primitives only).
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
