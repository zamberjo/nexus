import { describe, expect, it } from 'vitest';
import { AndSpecification, Specification } from '#core/shared/specification';

class Even extends Specification<number> {
	isSatisfiedBy(n: number): boolean {
		return n % 2 === 0;
	}
}
class GreaterThan extends Specification<number> {
	constructor(readonly min: number) {
		super();
	}
	isSatisfiedBy(n: number): boolean {
		return n > this.min;
	}
}

describe('Composición de especificaciones', () => {
	const numbers = [1, 2, 3, 4, 5, 6];

	it('and / or / not combinan predicados', () => {
		expect(new Even().and(new GreaterThan(3)).filter(numbers)).toEqual([4, 6]);
		expect(new Even().or(new GreaterThan(4)).filter(numbers)).toEqual([2, 4, 5, 6]);
		expect(new Even().not().filter(numbers)).toEqual([1, 3, 5]);
	});

	it('expone el árbol para que un adaptador pueda traducirlo (p. ej. a SQL)', () => {
		const spec = new Even().and(new GreaterThan(3));
		expect(spec).toBeInstanceOf(AndSpecification);
		const tree = spec as AndSpecification<number>;
		expect(tree.left).toBeInstanceOf(Even);
		expect((tree.right as GreaterThan).min).toBe(3);
	});
});
