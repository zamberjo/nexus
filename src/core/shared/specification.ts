/**
 * Specification Pattern.
 *
 * Una especificación encapsula un predicado de negocio reutilizable y
 * componible (`and` / `or` / `not`). Los compuestos exponen su estructura
 * (`left`, `right`, `inner`) para que un adaptador de persistencia pueda
 * recorrer el árbol y traducirlo a SQL en lugar de filtrar en memoria.
 */
export abstract class Specification<T> {
	abstract isSatisfiedBy(candidate: T): boolean;

	and(other: Specification<T>): Specification<T> {
		return new AndSpecification(this, other);
	}

	or(other: Specification<T>): Specification<T> {
		return new OrSpecification(this, other);
	}

	not(): Specification<T> {
		return new NotSpecification(this);
	}

	/** Filtra una colección en memoria preservando el orden. */
	filter(candidates: readonly T[]): readonly T[] {
		return candidates.filter((c) => this.isSatisfiedBy(c));
	}
}

export class AndSpecification<T> extends Specification<T> {
	constructor(
		readonly left: Specification<T>,
		readonly right: Specification<T>
	) {
		super();
	}
	isSatisfiedBy(candidate: T): boolean {
		return this.left.isSatisfiedBy(candidate) && this.right.isSatisfiedBy(candidate);
	}
}

export class OrSpecification<T> extends Specification<T> {
	constructor(
		readonly left: Specification<T>,
		readonly right: Specification<T>
	) {
		super();
	}
	isSatisfiedBy(candidate: T): boolean {
		return this.left.isSatisfiedBy(candidate) || this.right.isSatisfiedBy(candidate);
	}
}

export class NotSpecification<T> extends Specification<T> {
	constructor(readonly inner: Specification<T>) {
		super();
	}
	isSatisfiedBy(candidate: T): boolean {
		return !this.inner.isSatisfiedBy(candidate);
	}
}

/** Especificación neutra: útil como semilla al componer filtros dinámicos. */
export class AnySpecification<T> extends Specification<T> {
	isSatisfiedBy(): boolean {
		return true;
	}
}
