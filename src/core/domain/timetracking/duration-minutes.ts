import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

/** Tope de seguridad: ninguna estimación ni imputación razonable supera 1000 h. */
const MAX_MINUTES = 1000 * 60;

/**
 * Duración en minutos enteros y no negativos. Es la unidad de estimación,
 * capacidad diaria y tiempo imputado en todo el dominio.
 */
export class DurationMinutes extends ValueObject<{ minutes: number }> {
	static readonly ZERO = new DurationMinutes(0);

	private constructor(minutes: number) {
		super({ minutes });
	}

	static of(minutes: number): Result<DurationMinutes, ValidationError> {
		if (!Number.isInteger(minutes)) {
			return err(new ValidationError('duration', `must be a whole number of minutes, got ${minutes}`));
		}
		if (minutes < 0) return err(new ValidationError('duration', 'cannot be negative'));
		if (minutes > MAX_MINUTES) return err(new ValidationError('duration', `cannot exceed ${MAX_MINUTES} minutes`));
		return ok(new DurationMinutes(minutes));
	}

	static fromHours(hours: number): Result<DurationMinutes, ValidationError> {
		return DurationMinutes.of(Math.round(hours * 60));
	}

	/**
	 * Parsea entradas de teclado: `90`, `90m`, `1.5h`, `1h30m`, `1h 30m`.
	 * Pensado para la Command Palette ("estimar 1h30").
	 */
	static parse(input: string): Result<DurationMinutes, ValidationError> {
		const text = input.trim().toLowerCase().replace(/\s+/g, '');
		if (/^\d+$/.test(text)) return DurationMinutes.of(Number(text));
		const match = /^(?:(\d+(?:[.,]\d+)?)h)?(?:(\d+)m?)?$/.exec(text);
		if (!match || (match[1] === undefined && match[2] === undefined)) {
			return err(new ValidationError('duration', `cannot parse "${input}"`));
		}
		const hours = match[1] === undefined ? 0 : Number(match[1].replace(',', '.'));
		const minutes = match[2] === undefined ? 0 : Number(match[2]);
		return DurationMinutes.of(Math.round(hours * 60) + minutes);
	}

	get minutes(): number {
		return this.props.minutes;
	}

	get hours(): number {
		return this.props.minutes / 60;
	}

	isZero(): boolean {
		return this.minutes === 0;
	}

	plus(other: DurationMinutes): Result<DurationMinutes, ValidationError> {
		return DurationMinutes.of(this.minutes + other.minutes);
	}

	/** Resta saturada en cero: "lo que queda" nunca es negativo. */
	minusOrZero(other: DurationMinutes): DurationMinutes {
		return new DurationMinutes(Math.max(0, this.minutes - other.minutes));
	}

	isGreaterThan(other: DurationMinutes): boolean {
		return this.minutes > other.minutes;
	}

	isAtMost(other: DurationMinutes): boolean {
		return this.minutes <= other.minutes;
	}

	/** `0m`, `45m`, `2h`, `1h 30m`. */
	format(): string {
		const h = Math.floor(this.minutes / 60);
		const m = this.minutes % 60;
		if (h === 0) return `${m}m`;
		return m === 0 ? `${h}h` : `${h}h ${m}m`;
	}

	override toString(): string {
		return this.format();
	}
}

/** Suma una lista de duraciones; la suma de duraciones válidas solo falla si supera el tope. */
export function sumDurations(
	durations: readonly DurationMinutes[]
): Result<DurationMinutes, ValidationError> {
	return DurationMinutes.of(durations.reduce((acc, d) => acc + d.minutes, 0));
}
