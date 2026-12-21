import type { DomainEvent } from './domain-event';
import type { ValueObject } from './value-object';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyId = ValueObject<any>;

/**
 * Equality is by identity (`id`), never by attributes.
 *
 * Entities are immutable: each transition returns a new instance carrying the
 * pending domain events (`domainEvents`). Whoever persists the aggregate
 * publishes them and continues with the clean copy from `clearEvents()`.
 */
export abstract class Entity<Id extends AnyId> {
	abstract readonly id: Id;
	abstract readonly domainEvents: readonly DomainEvent[];

	equals(other: Entity<Id> | null): boolean {
		if (other === null || other.constructor !== this.constructor) return false;
		return this.id.equals(other.id);
	}
}
