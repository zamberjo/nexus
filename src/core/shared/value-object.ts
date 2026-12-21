/**
 * Value objects have no identity, are immutable and compare structurally
 * (all their properties). Nested value objects are compared with their own
 * `equals`.
 */
export abstract class ValueObject<P extends Record<string, unknown>> {
	protected readonly props: Readonly<P>;

	protected constructor(props: P) {
		this.props = Object.freeze({ ...props });
	}

	equals(other: ValueObject<P> | null): boolean {
		if (other === null || other.constructor !== this.constructor) return false;
		const keys = Object.keys(this.props) as (keyof P)[];
		return keys.every((key) => valuesEqual(this.props[key], other.props[key]));
	}
}

function valuesEqual(a: unknown, b: unknown): boolean {
	if (a instanceof ValueObject) return b instanceof ValueObject && a.equals(b);
	return Object.is(a, b);
}
