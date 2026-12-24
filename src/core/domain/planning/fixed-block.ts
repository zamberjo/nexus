import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { LocalDate } from '../../shared/time';
import { DurationMinutes } from '../timetracking/duration-minutes';

const MAX_TITLE = 80;
const MINUTES_PER_DAY = 24 * 60;

export interface FixedBlockProps {
	readonly id: string;
	readonly title: string;
	/** Days of the week it repeats on, 0 is Monday. */
	readonly weekdays: readonly number[];
	/** Minutes since midnight. */
	readonly startMinute: number;
	readonly endMinute: number;
}

/** Time taken every week by something that is not a task (a daily, lunch), so it can't be planned. */
export class FixedBlock {
	private constructor(private readonly props: FixedBlockProps) {}

	static of(input: FixedBlockProps): Result<FixedBlock, ValidationError> {
		const title = input.title.trim();
		if (title === '' || title.length > MAX_TITLE) return err(new ValidationError('title', `must have between 1 and ${MAX_TITLE} characters`));
		const weekdays = [...new Set(input.weekdays)].sort((a, b) => a - b);
		if (weekdays.length === 0 || weekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return err(new ValidationError('weekdays', 'needs at least one day of the week'));
		const { startMinute, endMinute } = input;
		if (![startMinute, endMinute].every(Number.isInteger) || startMinute < 0 || endMinute > MINUTES_PER_DAY || startMinute >= endMinute) {
			return err(new ValidationError('time', 'must end after it starts, on the same day'));
		}
		return ok(new FixedBlock({ id: input.id, title, weekdays, startMinute, endMinute }));
	}

	get id(): string {
		return this.props.id;
	}
	get title(): string {
		return this.props.title;
	}
	get weekdays(): readonly number[] {
		return this.props.weekdays;
	}
	get startMinute(): number {
		return this.props.startMinute;
	}
	get endMinute(): number {
		return this.props.endMinute;
	}

	isOn(date: LocalDate): boolean {
		return this.weekdays.includes(date.weekday);
	}
}

/** The blocks of a day, in order. */
export function blocksOn(blocks: readonly FixedBlock[], date: LocalDate): readonly FixedBlock[] {
	return blocks.filter((b) => b.isOn(date)).sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);
}

/** Time the blocks take in a day. Overlapping ones count once. */
export function reservedTime(blocks: readonly FixedBlock[], date: LocalDate): DurationMinutes {
	let total = 0;
	let until = 0;
	for (const block of blocksOn(blocks, date)) {
		total += Math.max(0, block.endMinute - Math.max(until, block.startMinute));
		until = Math.max(until, block.endMinute);
	}
	return DurationMinutes.of(total).unwrapOr(DurationMinutes.ZERO);
}
