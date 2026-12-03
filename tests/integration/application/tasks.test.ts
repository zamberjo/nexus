import { beforeEach, describe, expect, it } from 'vitest';
import { CreateTask } from '#core/application/tasks/create-task';
import { EditTask } from '#core/application/tasks/edit-task';
import { CompleteTask, ReopenTask } from '#core/application/tasks/complete-task';
import { SearchTasks } from '#core/application/tasks/search-tasks';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

let app: ReturnType<typeof testApp>;
let create: CreateTask;

beforeEach(() => {
	app = testApp();
	create = new CreateTask(app.factory, app.tasks);
});

const newTask = (title: string, extra: Partial<{ priority: string; estimateMinutes: number; dueDate: string }> = {}) =>
	create.execute({ title, priority: null, estimateMinutes: null, dueDate: null, ...extra }).then(unwrap);

describe('Crear y editar tareas', () => {
	it('una tarea creada se puede leer y deja su evento en el log', async () => {
		const task = await newTask('Preparar demo', { estimateMinutes: 45 });
		expect(task.domainEvents).toEqual([]);
		expect(unwrap(await app.tasks.findById(task.id))?.estimate?.minutes).toBe(45);
		expect(app.db.raw.prepare('SELECT event_type FROM domain_events').all()).toEqual([{ event_type: 'TaskCreated' }]);
	});

	it('un título vacío no llega a la base de datos', async () => {
		const error = unwrapErr(await create.execute({ title: '  ', priority: null, estimateMinutes: null, dueDate: null }));
		expect(error.kind).toBe('ValidationError');
		expect(app.db.raw.prepare('SELECT count(*) AS n FROM tasks').get()).toEqual({ n: 0 });
	});

	it('editar cambia solo los campos indicados y null borra la estimación', async () => {
		const task = await newTask('Preparar demo', { estimateMinutes: 45, priority: 'low' });
		app.clock.set('2026-11-03T10:00:00Z');
		const edited = unwrap(await new EditTask(app.tasks, app.clock).execute({ taskId: task.id.value, priority: 'high', estimateMinutes: null }));

		expect(edited.title.value).toBe('Preparar demo');
		expect(edited.priority.level).toBe('high');
		expect(edited.estimate).toBeNull();
		expect(unwrap(await app.tasks.findById(task.id))?.priority.level).toBe('high');
	});

	it('una edición sin cambios no escribe nada', async () => {
		const task = await newTask('Preparar demo');
		unwrap(await new EditTask(app.tasks, app.clock).execute({ taskId: task.id.value, title: 'Preparar demo' }));
		expect(app.db.raw.prepare('SELECT version FROM tasks').get()).toEqual({ version: 1 });
	});

	it('editar una tarea inexistente es NotFoundError', async () => {
		expect(unwrapErr(await new EditTask(app.tasks, app.clock).execute({ taskId: 'ghost', title: 'x' })).kind).toBe('NotFoundError');
	});
});

describe('Completar y reabrir', () => {
	it('completar para el cronómetro de esa tarea en el mismo instante', async () => {
		const task = await newTask('Revisar PR');
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: task.id.value, note: null }));
		app.clock.set('2026-11-03T09:40:00Z');

		const done = unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(task.id.value));
		expect(done.isCompleted).toBe(true);
		expect(unwrap(await app.timeEntries.findRunning())).toBeNull();
		const [entry] = unwrap(await app.timeEntries.findByTask(task.id));
		expect(entry!.endedAt?.toIso()).toBe('2026-11-03T09:40:00.000Z');
	});

	it('completar no toca el cronómetro de otra tarea', async () => {
		const a = await newTask('A');
		const b = await newTask('B');
		unwrap(await new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId: b.id.value, note: null }));
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(a.id.value));
		expect(unwrap(await app.timeEntries.findRunning())?.taskId.value).toBe(b.id.value);
	});

	it('completar dos veces falla con el error del dominio y reabrir la devuelve a abierta', async () => {
		const task = await newTask('A');
		const complete = new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs);
		unwrap(await complete.execute(task.id.value));
		expect(unwrapErr(await complete.execute(task.id.value)).kind).toBe('TaskAlreadyCompletedError');

		const reopened = unwrap(await new ReopenTask(app.tasks, app.clock).execute(task.id.value));
		expect(reopened.isCompleted).toBe(false);
	});
});

describe('Búsqueda', () => {
	it('combina texto sin tildes y estado', async () => {
		await newTask('Configuración del Kanban');
		const done = await newTask('Configurar CI');
		await newTask('Otra cosa');
		unwrap(await new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(done.id.value));

		const found = unwrap(await new SearchTasks(app.tasks).execute('configur is:open'));
		expect(found.map((t) => t.title.value)).toEqual(['Configuración del Kanban']);
	});
});
