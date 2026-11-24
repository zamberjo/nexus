/**
 * Base para Value Objects: sin identidad, inmutables y con igualdad
 * estructural (todas sus propiedades). Las propiedades anidadas que sean a su
 * vez Value Objects se comparan con su propio `equals`.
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
