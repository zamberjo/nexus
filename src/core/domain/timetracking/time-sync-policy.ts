import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { TimeEntry } from './time-entry';

export type RoundingMode = 'up' | 'nearest' | 'down';
/** Unidad del Custom Field numérico de GitHub Projects v2 donde se escribe el tiempo imputado. */
export type TimeFieldUnit = 'minutes' | 'hours';

export interface TimeSyncPolicyConfig {
	/** Granularidad del redondeo (1 = sin redondeo). */
	readonly roundingIncrementMinutes: number;
	readonly roundingMode: RoundingMode;
	/** Cambio mínimo (en minutos, tras redondear) para que merezca la pena subir el valor. */
	readonly minimumDeltaMinutes: number;
	readonly fieldUnit: TimeFieldUnit;
	/** Si `false`, no se sube nada mientras haya un cronómetro corriendo en la tarea. */
	readonly pushWhileRunning: boolean;
}

export type SyncSkipReason = 'timer_running' | 'nothing_tracked' | 'unchanged' | 'below_minimum_delta';

export type TimeSyncDecision =
	| { readonly kind: 'push'; readonly roundedMinutes: number; readonly fieldValue: number }
	| { readonly kind: 'skip'; readonly reason: SyncSkipReason; readonly roundedMinutes: number };

export interface TimeSyncInput {
	/** Todas las entradas de UNA tarea. */
	readonly entries: readonly TimeEntry[];
	readonly now: Instant;
	/** Último valor escrito con éxito en el Custom Field; `null` si nunca se ha sincronizado. */
	readonly lastSyncedFieldValue: number | null;
	/**
	 * Minutos que ya tenía el Custom Field cuando Nexus empezó a seguir la
	 * issue (tiempo apuntado a mano o desde otra herramienta). Se suman al
	 * tiempo de Nexus para no borrarlos al subir el total.
	 */
	readonly baselineMinutes: number;
}

const MS_PER_MINUTE = 60_000;
/** Precisión decimal al escribir horas (0.25 h, 1.5 h...). */
const HOURS_DECIMALS = 2;

/**
 * Decide cuándo y con qué valor se sube el tiempo imputado de una tarea al
 * Custom Field de GitHub Projects v2.
 *
 * - Acumula en milisegundos y redondea una sola vez sobre el total, para no
 *   perder minutos con muchas sesiones cortas.
 * - Evita ruido en GitHub: no sube si el cambio es menor que `minimumDeltaMinutes`
 *   o si el cronómetro sigue corriendo (salvo que se configure lo contrario).
 * - El valor escrito es el TOTAL absoluto, nunca un incremento: subirlo dos
 *   veces produce el mismo resultado (idempotente frente a reintentos del Outbox).
 */
export class TimeSyncPolicy {
	static readonly DEFAULT_CONFIG: TimeSyncPolicyConfig = {
		roundingIncrementMinutes: 15,
		roundingMode: 'nearest',
		minimumDeltaMinutes: 15,
		fieldUnit: 'hours',
		pushWhileRunning: false
	};

	private constructor(readonly config: TimeSyncPolicyConfig) {}

	static create(config: TimeSyncPolicyConfig): Result<TimeSyncPolicy, ValidationError> {
		const { roundingIncrementMinutes: inc, minimumDeltaMinutes: delta } = config;
		if (!Number.isInteger(inc) || inc < 1 || inc > 60) {
			return err(new ValidationError('timeSync.roundingIncrementMinutes', 'must be an integer between 1 and 60'));
		}
		if (!Number.isInteger(delta) || delta < 0) {
			return err(new ValidationError('timeSync.minimumDeltaMinutes', 'must be a non-negative integer'));
		}
		return ok(new TimeSyncPolicy({ ...config }));
	}

	static default(): TimeSyncPolicy {
		return new TimeSyncPolicy(TimeSyncPolicy.DEFAULT_CONFIG);
	}

	/** Minutos trabajados (sin redondear al incremento), sumando en ms y redondeando al minuto al final. */
	trackedMinutes(entries: readonly TimeEntry[], now: Instant): number {
		const totalMs = entries.reduce((acc, entry) => acc + entry.elapsedMs(now), 0);
		return Math.round(totalMs / MS_PER_MINUTE);
	}

	round(minutes: number): number {
		const inc = this.config.roundingIncrementMinutes;
		const units = minutes / inc;
		const rounded =
			this.config.roundingMode === 'up'
				? Math.ceil(units)
				: this.config.roundingMode === 'down'
					? Math.floor(units)
					: Math.round(units);
		return rounded * inc;
	}

	toFieldValue(minutes: number): number {
		if (this.config.fieldUnit === 'minutes') return minutes;
		const factor = 10 ** HOURS_DECIMALS;
		return Math.round((minutes / 60) * factor) / factor;
	}

	fromFieldValue(value: number): number {
		return this.config.fieldUnit === 'minutes' ? Math.round(value) : Math.round(value * 60);
	}

	decide(input: TimeSyncInput): TimeSyncDecision {
		const trackedRounded = this.round(this.trackedMinutes(input.entries, input.now));
		const roundedMinutes = input.baselineMinutes + trackedRounded;

		if (!this.config.pushWhileRunning && input.entries.some((e) => e.isRunning)) {
			return { kind: 'skip', reason: 'timer_running', roundedMinutes };
		}
		if (input.lastSyncedFieldValue === null && trackedRounded === 0) {
			return { kind: 'skip', reason: 'nothing_tracked', roundedMinutes };
		}
		// Sin subida previa, el campo de GitHub tiene la base.
		const lastMinutes =
			input.lastSyncedFieldValue === null ? input.baselineMinutes : this.fromFieldValue(input.lastSyncedFieldValue);
		const delta = Math.abs(roundedMinutes - lastMinutes);
		if (input.lastSyncedFieldValue !== null && delta === 0) {
			return { kind: 'skip', reason: 'unchanged', roundedMinutes };
		}
		if (delta < this.config.minimumDeltaMinutes) {
			return { kind: 'skip', reason: 'below_minimum_delta', roundedMinutes };
		}
		return { kind: 'push', roundedMinutes, fieldValue: this.toFieldValue(roundedMinutes) };
	}
}
