import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { LocalDate } from '../../shared/time';
import type { Task } from '../task/task';
import type { TaskId } from '../task/task-id';
import { OpenTaskSpec } from '../task/task-specifications';
import { DurationMinutes } from '../timetracking/duration-minutes';
import type { DailyPlan } from './daily-plan';
import { FitsInRemainingTimeSpec, OverdueOrCarriedOverSpec, UnscheduledTasksSpec } from './planning-specifications';

export interface AutoScheduleConfig {
	/**
	 * Columnas del Kanban por orden de preferencia (nombre, sin distinguir
	 * mayúsculas). Ej: `['In Progress', 'Todo']`. Las columnas no listadas van
	 * después; las tareas sin columna, al final.
	 */
	readonly preferredColumns: readonly string[];
	/** Columnas que nunca se proponen. Ej: `['Done', 'Blocked']`. */
	readonly excludedColumns: readonly string[];
	/** Estimación a asumir para tareas sin estimar; `null` = no proponerlas. */
	readonly unestimatedFallback: DurationMinutes | null;
}

export interface AutoScheduleInput {
	readonly plan: DailyPlan;
	readonly today: LocalDate;
	/** Todas las tareas conocidas (incluidas las ya planificadas, para calcular la carga). */
	readonly tasks: readonly Task[];
	/** Tareas que se quedaron sin hacer en planes anteriores. */
	readonly carriedOverIds: ReadonlySet<string>;
}

export type AutoScheduleSkipReason = 'no_estimate' | 'does_not_fit';

export interface AutoScheduleProposal {
	/** Tareas a añadir al plan, en el orden en que deberían abordarse. */
	readonly toSchedule: readonly TaskId[];
	readonly skipped: readonly { readonly taskId: TaskId; readonly reason: AutoScheduleSkipReason }[];
	/** Tiempo que quedaría libre tras aplicar la propuesta. */
	readonly remainingAfter: DurationMinutes;
}

/**
 * Propone qué tareas encajan hoy según capacidad, estimaciones, columna del
 * Kanban y prioridad. Es pura y determinista: no modifica el plan, solo
 * devuelve una propuesta que el usuario acepta (`DailyPlan.scheduleAll`).
 *
 * Orden de preferencia:
 *  1. Vencidas o arrastradas de días anteriores.
 *  2. Columna del Kanban según `preferredColumns`.
 *  3. Prioridad (urgent → none).
 *  4. Fecha límite más cercana (sin fecha, al final).
 *  5. Estimación más corta (rellena mejor el hueco).
 *  6. Antigüedad, y por último id (desempate estable).
 *
 * Llenado voraz: si una tarea no cabe se salta y se sigue probando con las
 * siguientes, que pueden ser más pequeñas.
 */
export class DailyAutoSchedulePolicy {
	private constructor(readonly config: AutoScheduleConfig) {}

	static create(config: AutoScheduleConfig): Result<DailyAutoSchedulePolicy, ValidationError> {
		const preferred = new Set(config.preferredColumns.map(normalize));
		const clash = config.excludedColumns.find((c) => preferred.has(normalize(c)));
		if (clash !== undefined) {
			return err(new ValidationError('autoSchedule.excludedColumns', `"${clash}" is both preferred and excluded`));
		}
		return ok(new DailyAutoSchedulePolicy(config));
	}

	propose(input: AutoScheduleInput): AutoScheduleProposal {
		const urgentSpec = new OverdueOrCarriedOverSpec(input.today, input.carriedOverIds);
		const excluded = new Set(this.config.excludedColumns.map(normalize));
		const eligible = new OpenTaskSpec()
			.and(new UnscheduledTasksSpec(input.plan))
			.filter(input.tasks)
			.filter((t) => t.kanbanColumn === null || !excluded.has(normalize(t.kanbanColumn.name)));

		const ranked = [...eligible].sort((a, b) => this.compare(a, b, urgentSpec.isSatisfiedBy.bind(urgentSpec)));

		let remaining = input.plan.usage(input.tasks).remaining;
		const toSchedule: TaskId[] = [];
		const skipped: { taskId: TaskId; reason: AutoScheduleSkipReason }[] = [];

		for (const task of ranked) {
			const estimate = task.estimate ?? this.config.unestimatedFallback;
			if (estimate === null) {
				skipped.push({ taskId: task.id, reason: 'no_estimate' });
				continue;
			}
			if (!new FitsInRemainingTimeSpec(remaining, this.config.unestimatedFallback).isSatisfiedBy(task)) {
				skipped.push({ taskId: task.id, reason: 'does_not_fit' });
				continue;
			}
			toSchedule.push(task.id);
			remaining = remaining.minusOrZero(estimate);
		}

		return { toSchedule, skipped, remainingAfter: remaining };
	}

	private compare(a: Task, b: Task, isUrgent: (t: Task) => boolean): number {
		return (
			Number(isUrgent(b)) - Number(isUrgent(a)) ||
			this.columnRank(a) - this.columnRank(b) ||
			b.priority.rank - a.priority.rank ||
			compareDueDates(a, b) ||
			(a.estimate?.minutes ?? Number.MAX_SAFE_INTEGER) - (b.estimate?.minutes ?? Number.MAX_SAFE_INTEGER) ||
			a.createdAt.epochMs - b.createdAt.epochMs ||
			a.id.value.localeCompare(b.id.value)
		);
	}

	/** Columnas preferidas: su índice. Otras columnas: después. Sin columna: al final. */
	private columnRank(task: Task): number {
		const preferred = this.config.preferredColumns.length;
		if (task.kanbanColumn === null) return preferred + 1;
		const index = this.config.preferredColumns.findIndex((c) => normalize(c) === normalize(task.kanbanColumn!.name));
		return index === -1 ? preferred : index;
	}
}

function compareDueDates(a: Task, b: Task): number {
	if (a.dueDate === null && b.dueDate === null) return 0;
	if (a.dueDate === null) return 1;
	if (b.dueDate === null) return -1;
	return a.dueDate.iso.localeCompare(b.dueDate.iso);
}

function normalize(column: string): string {
	return column.trim().toLowerCase();
}
