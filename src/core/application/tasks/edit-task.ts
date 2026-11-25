import { combine, err, ok, type AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError, ValidationError } from '../../shared/errors';
import type { ClockPort } from '../../shared/clock';
import { parseNullable } from '../../shared/nullable';
import { LocalDate } from '../../shared/time';
import type { Task } from '../../domain/task/task';
import { TaskPriority } from '../../domain/task/task-priority';
import type { TaskRepository } from '../../domain/task/task-repository';
import { TaskTitle } from '../../domain/task/task-title';
import { DurationMinutes } from '../../domain/timetracking/duration-minutes';
import { loadTask } from '../loaders';

/**
 * Campos editables a mano. Un campo ausente no cambia; `null` en
 * `estimateMinutes` o `dueDate` lo borra.
 */
export interface EditTaskInput {
	readonly taskId: string;
	readonly title?: string;
	readonly priority?: string;
	readonly estimateMinutes?: number | null;
	readonly dueDate?: string | null;
}

export class EditTask {
	constructor(
		private readonly tasks: TaskRepository,
		private readonly clock: ClockPort
	) {}

	async execute(input: EditTaskInput): AsyncResult<Task, ValidationError | StorageError | NotFoundError> {
		const parsed = combine([
			input.title === undefined ? ok<null, ValidationError>(null) : TaskTitle.of(input.title),
			input.priority === undefined ? ok<null, ValidationError>(null) : TaskPriority.of(input.priority),
			input.estimateMinutes === undefined ? ok<undefined, ValidationError>(undefined) : parseNullable(input.estimateMinutes, DurationMinutes.of),
			input.dueDate === undefined ? ok<undefined, ValidationError>(undefined) : parseNullable(input.dueDate, LocalDate.parse)
		]);
		if (parsed.isErr()) return err(parsed.error);
		const [title, priority, estimate, dueDate] = parsed.value;

		const loaded = await loadTask(this.tasks, input.taskId);
		if (loaded.isErr()) return err(loaded.error);

		const now = this.clock.now();
		let task = loaded.value;
		if (title !== null) task = task.rename(title, now);
		if (priority !== null) task = task.prioritize(priority, now);
		if (estimate !== undefined) task = task.estimateAs(estimate, now);
		if (dueDate !== undefined) task = task.scheduleDueDate(dueDate, now);

		// Las transiciones sin cambios no emiten evento: no hay nada que escribir.
		if (task.domainEvents.length === 0) return ok(task);
		const saved = await this.tasks.update(task);
		return saved.isErr() ? err(saved.error) : ok(task.clearEvents());
	}
}
