/**
 * Specification pattern.
 *
 * A specification wraps a reusable, composable business predicate
 * (`and` / `or` / `not`). Composites expose their structure (`left`, `right`,
 * `inner`) so a persistence adapter can walk the tree and translate it to SQL
 * instead of filtering in memory.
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

	/** Filters in memory, preserving order. */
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

/** Matches everything: the seed when composing dynamic filters. */
export class AnySpecification<T> extends Specification<T> {
	isSatisfiedBy(): boolean {
		return true;
	}
}
