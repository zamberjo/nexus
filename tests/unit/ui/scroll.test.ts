import { describe, expect, it } from 'vitest';
import { scrollTarget } from '../../../src/ui/scroll';

describe('Scrolling the detail with the keyboard', () => {
	const box = { scrollTop: 500, scrollHeight: 2000, clientHeight: 1000 };

	it('a line moves a little, a page almost a whole screen, and Home and End go to the edges', () => {
		expect([scrollTarget(box, 'line-up'), scrollTarget(box, 'line-down')]).toEqual([436, 564]);
		expect([scrollTarget({ ...box, scrollHeight: 5000 }, 'page-down'), scrollTarget({ ...box, scrollTop: 1000 }, 'page-up')]).toEqual([1400, 100]);
		expect([scrollTarget(box, 'start'), scrollTarget(box, 'end')]).toEqual([0, 1000]);
	});

	it('never goes past the edges, not even when everything fits', () => {
		expect([scrollTarget({ ...box, scrollTop: 10 }, 'page-up'), scrollTarget({ ...box, scrollTop: 990 }, 'line-down')]).toEqual([0, 1000]);
		expect(scrollTarget({ scrollTop: 0, scrollHeight: 300, clientHeight: 1000 }, 'end')).toBe(0);
	});
});
