import type { ClockPort } from '#core/shared/clock';
import type { IdGeneratorPort } from '#core/shared/id-generator';
import type { Result } from '#core/shared/result';
import { Instant, LocalDate } from '#core/shared/time';
import { TaskFactory } from '#core/domain/task/task-factory';
import type { Task } from '#core/domain/task/task';
import type { TaskSnapshot } from '#core/domain/task/task-snapshot';
import { TaskId } from '#core/domain/task/task-id';

/** Desenvuelve un `Ok` o hace fallar el test con el error. Solo para tests. */
export function unwrap<T, E>(result: Result<T, E>): T {
	if (result.isErr()) throw new Error(`expected Ok, got Err: ${JSON.stringify(result.error)}`);
	return result.value;
}

/** Desenvuelve un `Err` o hace fallar el test. */
export function unwrapErr<T, E>(result: Result<T, E>): E {
	if (result.isOk()) throw new Error(`expected Err, got Ok: ${String(result.value)}`);
	return result.error;
}

export const at = (iso: string): Instant => unwrap(Instant.fromIso(iso));
export const day = (iso: string): LocalDate => unwrap(LocalDate.parse(iso));
export const taskId = (value: string): TaskId => unwrap(TaskId.of(value));

/** Los relojes de test cuentan los días en UTC. */
function utcDayBounds(date: LocalDate): { start: Instant; end: Instant } {
	const start = at(`${date.iso}T00:00:00Z`);
	return { start, end: unwrap(Instant.fromEpochMs(start.epochMs + 86_400_000)) };
}

export class FixedClock implements ClockPort {
	constructor(
		private readonly instant: Instant,
		private readonly date: LocalDate
	) {}
	now(): Instant {
		return this.instant;
	}
	today(): LocalDate {
		return this.date;
	}
	dayBounds(date: LocalDate): { start: Instant; end: Instant } {
		return utcDayBounds(date);
	}
}

export class SequentialIds implements IdGeneratorPort {
	private counter = 0;
	constructor(private readonly prefix = 'id') {}
	next(): string {
		this.counter += 1;
		return `${this.prefix}-${this.counter}`;
	}
}

const BASE_SNAPSHOT: TaskSnapshot = {
	id: 'task-1',
	title: 'Implement login',
	github: null,
	kanbanColumn: null,
	priority: 'none',
	estimateMinutes: null,
	dueDate: null,
	linkedPullRequests: [],
	details: { labels: [], assignees: [], commentCount: 0, fields: [] },
	completedAt: null,
	createdAt: Date.parse('2026-11-01T09:00:00Z'),
	updatedAt: Date.parse('2026-11-01T09:00:00Z')
};

export const GITHUB_IN_PROJECT: NonNullable<TaskSnapshot['github']> = {
	repository: 'acme/web',
	issueNumber: 42,
	issueNodeId: 'I_kwDOA42',
	projectItemId: 'PVTI_42',
	projectConfigId: null
};

const factory = new TaskFactory(new SequentialIds(), new FixedClock(at('2026-11-01T09:00:00Z'), day('2026-11-01')));

/** Reconstituye una tarea válida sobrescribiendo solo los campos relevantes para el test. */
export function aTask(overrides: Partial<TaskSnapshot> = {}): Task {
	return unwrap(factory.reconstitute({ ...BASE_SNAPSHOT, ...overrides }));
}

/** Reloj que los tests mueven a mano (cronómetros, varios días seguidos). */
export class TestClock implements ClockPort {
	constructor(
		private instant: Instant,
		private date: LocalDate
	) {}
	now(): Instant {
		return this.instant;
	}
	today(): LocalDate {
		return this.date;
	}
	dayBounds(date: LocalDate): { start: Instant; end: Instant } {
		return utcDayBounds(date);
	}
	set(iso: string): void {
		this.instant = at(iso);
		this.date = day(iso.slice(0, 10));
	}
}
