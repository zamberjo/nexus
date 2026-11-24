import type { DomainEvent } from './domain-event';
import type { ValueObject } from './value-object';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyId = ValueObject<any>;

/**
 * Base para entidades: la igualdad es por identidad (`id`), nunca por atributos.
 *
 * Las entidades son inmutables: cada transición devuelve una instancia nueva
 * que arrastra los eventos de dominio pendientes (`domainEvents`). Quien
 * persiste el agregado los publica y continúa con la copia limpia que
 * devuelve `clearEvents()`.
 */
export abstract class Entity<Id extends AnyId> {
	abstract readonly id: Id;
	abstract readonly domainEvents: readonly DomainEvent[];

	equals(other: Entity<Id> | null): boolean {
		if (other === null || other.constructor !== this.constructor) return false;
		return this.id.equals(other.id);
	}
}
