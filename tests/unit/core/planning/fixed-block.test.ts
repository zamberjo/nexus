import { describe, expect, it } from 'vitest';
import { blocksOn, FixedBlock, reservedTime, type FixedBlockProps } from '#core/domain/planning/fixed-block';
import { day, unwrap, unwrapErr } from '../../../support/fixtures';

const props: FixedBlockProps = { id: 'b', title: 'Daily', weekdays: [0, 1, 2, 3, 4], startMinute: 9 * 60 + 30, endMinute: 9 * 60 + 45 };
const block = (overrides: Partial<FixedBlockProps> = {}) => unwrap(FixedBlock.of({ ...props, ...overrides }));
const TUESDAY = day('2026-12-22');
const SUNDAY = day('2026-12-27');

describe('Fixed blocks', () => {
	it('repeat on their weekdays, listed by time', () => {
		const lunch = block({ title: 'Comida', weekdays: [6, 1, 1], startMinute: 14 * 60, endMinute: 15 * 60 });
		expect(lunch.weekdays).toEqual([1, 6]);
		expect(blocksOn([lunch, block()], TUESDAY).map((b) => b.title)).toEqual(['Daily', 'Comida']);
		expect(blocksOn([lunch, block()], SUNDAY).map((b) => b.title)).toEqual(['Comida']);
	});

	it('take the time they cover, counting an overlap once', () => {
		const at = (startMinute: number, endMinute: number) => block({ startMinute, endMinute });
		expect(reservedTime([at(600, 660), at(630, 690), at(640, 650), at(720, 735)], TUESDAY).minutes).toBe(105);
		expect(reservedTime([block()], SUNDAY).minutes).toBe(0);
	});

	it('need a title, a day and an end after the start', () => {
		for (const [wrong, field] of [[{ title: ' ' }, 'title'], [{ weekdays: [] }, 'weekdays'], [{ weekdays: [7] }, 'weekdays'], [{ endMinute: 570 }, 'time'], [{ endMinute: 1441 }, 'time']] as const) {
			expect(unwrapErr(FixedBlock.of({ ...props, ...wrong })).field).toBe(field);
		}
	});
});
