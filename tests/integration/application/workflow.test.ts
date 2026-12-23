import { describe, expect, it } from 'vitest';
import { ConfigureProjectWorkflow } from '#core/application/tasks/workflow';
import { CompleteTask, ReopenTask, UndoTaskCompletion } from '#core/application/tasks/complete-task';
import { StartTimer } from '#core/application/timetracking/start-timer';
import { GitHubProjectConfig } from '#core/domain/project/github-project-config';
import { ProjectConfigId } from '#core/domain/project/project-config-id';
import { KanbanColumn } from '#core/domain/task/kanban-column';
import { combineAll } from '#core/shared/result';
import { testApp } from '../../support/app';
import { aTask, at, GITHUB_IN_PROJECT, unwrap, unwrapErr } from '../../support/fixtures';

const COLUMNS = [
	['opt_todo', 'Todo'],
	['opt_doing', 'In Progress'],
	['opt_techval', 'Tech validation'],
	['opt_done', 'Done']
] as const;

async function setup() {
	const app = testApp();
	const columns = unwrap(combineAll(COLUMNS.map(([id, name]) => KanbanColumn.of(id, name))));
	const config = unwrap(
		GitHubProjectConfig.configure({
			id: unwrap(ProjectConfigId.of('cfg')),
			project: { nodeId: 'PVT_1', ownerLogin: 'acme', ownerType: 'organization', number: 1, title: 'Sprint' },
			fieldMapping: { statusFieldId: 'PVTSSF_status', estimateFieldId: null, timeSpentFieldId: null },
			columns,
			importFilter: { onlyAssignedToMe: false, excludedColumnOptionIds: [] },
			timeFieldUnit: 'hours',
			at: at('2026-11-01T09:00:00Z')
		})
	);
	unwrap(await app.projectConfigs.create(config));
	const inColumn = (id: string, optionId: string, name: string, number: number) =>
		aTask({ id, title: id, github: { ...GITHUB_IN_PROJECT, issueNumber: number, issueNodeId: `I_${number}`, projectItemId: `PVTI_${number}`, projectConfigId: 'cfg' }, kanbanColumn: { optionId, name } });
	unwrap(await app.tasks.create(inColumn('todo', 'opt_todo', 'Todo', 1)));
	unwrap(await app.tasks.create(inColumn('review', 'opt_techval', 'Tech validation', 2)));
	unwrap(await app.tasks.create(aTask({ id: 'local', title: 'local' })));
	const configure = new ConfigureProjectWorkflow(app.projectConfigs, app.clock);
	const workflow = (onStartTimerOptionId: string | null, onCompleteOptionId: string | null, onReopenOptionId: string | null = null) =>
		configure.execute('cfg', { onStartTimerOptionId, onCompleteOptionId, onReopenOptionId, roundingIncrementMinutes: 15, minimumDeltaMinutes: 15 });
	return {
		app,
		workflow,
		configure,
		start: (taskId: string) => new StartTimer(app.tasks, app.timeEntries, app.ids, app.clock, app.projectConfigs).execute({ taskId, note: null }),
		complete: (taskId: string) => new CompleteTask(app.tasks, app.timeEntries, app.clock, app.projectConfigs).execute(taskId),
		reopen: (taskId: string) => new ReopenTask(app.tasks, app.clock, app.projectConfigs).execute(taskId),
		undoComplete: (taskId: string, column: KanbanColumn | null) => new UndoTaskCompletion(app.tasks, app.clock).execute(taskId, column),
		columnOf: async (taskId: string) => unwrap(await app.tasks.findById(aTask({ id: taskId }).id))?.kanbanColumn?.name ?? null,
		config: async () => unwrap(await app.projectConfigs.findById(unwrap(ProjectConfigId.of('cfg'))))!
	};
}

describe('Project workflow', () => {
	it('a new Project moves to its "in progress" column on start and on reopen, and does not move on complete', async () => {
		const { config } = await setup();
		expect((await config()).workflow).toEqual({ onStartTimerOptionId: 'opt_doing', onCompleteOptionId: null, onReopenOptionId: 'opt_doing' });
	});

	it('starting the timer moves a task from an earlier column to In Progress', async () => {
		const { start, columnOf } = await setup();
		unwrap(await start('todo'));
		expect(await columnOf('todo')).toBe('In Progress');
	});

	it('but does not move back one that is already further along', async () => {
		const { start, columnOf } = await setup();
		unwrap(await start('review'));
		expect(await columnOf('review')).toBe('Tech validation');
	});

	it('without a rule, starting moves nothing; and a local task has no column', async () => {
		const { start, columnOf, workflow } = await setup();
		unwrap(await workflow(null, null));
		unwrap(await start('todo'));
		expect(await columnOf('todo')).toBe('Todo');
		unwrap(await start('local'));
		expect(await columnOf('local')).toBeNull();
	});

	it('completing moves to the chosen column (e.g. Tech validation) and leaves it completed', async () => {
		const { app, complete, columnOf, workflow } = await setup();
		unwrap(await workflow('opt_doing', 'opt_techval'));
		unwrap(await complete('todo'));
		expect(await columnOf('todo')).toBe('Tech validation');
		expect(unwrap(await app.tasks.findById(aTask({ id: 'todo' }).id))?.isCompleted).toBe(true);
	});

	it('reopening goes back to the chosen column, even from a later one, and leaves it open', async () => {
		const { app, complete, reopen, columnOf, workflow } = await setup();
		unwrap(await workflow('opt_doing', 'opt_done', 'opt_doing'));
		unwrap(await complete('review'));
		expect(await columnOf('review')).toBe('Done');
		unwrap(await reopen('review'));
		expect(await columnOf('review')).toBe('In Progress');
		expect(unwrap(await app.tasks.findById(aTask({ id: 'review' }).id))?.isCompleted).toBe(false);
	});

	it('without a rule, reopening does not move it; and a local task just reopens', async () => {
		const { complete, reopen, columnOf, workflow } = await setup();
		unwrap(await workflow('opt_doing', 'opt_done', null));
		unwrap(await complete('todo'));
		unwrap(await reopen('todo'));
		expect(await columnOf('todo')).toBe('Done');
		unwrap(await complete('local'));
		expect(unwrap(await reopen('local')).isCompleted).toBe(false);
	});

	it('undoing a completion puts it back in the column it was in, not in the reopen one', async () => {
		const { complete, undoComplete, columnOf, workflow } = await setup();
		unwrap(await workflow('opt_doing', 'opt_done', 'opt_doing'));
		unwrap(await complete('review'));
		unwrap(await undoComplete('review', unwrap(KanbanColumn.of('opt_techval', 'Tech validation'))));
		expect(await columnOf('review')).toBe('Tech validation');
		unwrap(await complete('local'));
		expect(unwrap(await undoComplete('local', null)).isCompleted).toBe(false);
		expect(unwrapErr(await undoComplete('local', null)).kind).toBe('TaskNotCompletedError');
	});

	it('the workflow columns must belong to the Project', async () => {
		const { workflow } = await setup();
		expect(unwrapErr(await workflow('opt_nope', null)).kind).toBe('ValidationError');
		expect(unwrapErr(await workflow(null, null, 'opt_nope')).kind).toBe('ValidationError');
	});

	it('also saves the rounding and the minimum change used to push time', async () => {
		const { configure, config } = await setup();
		unwrap(await configure.execute('cfg', { onStartTimerOptionId: null, onCompleteOptionId: 'opt_done', onReopenOptionId: null, roundingIncrementMinutes: 5, minimumDeltaMinutes: 0 }));
		const saved = await config();
		expect(saved.timeSync).toMatchObject({ roundingIncrementMinutes: 5, minimumDeltaMinutes: 0 });
		expect(saved.workflow).toEqual({ onStartTimerOptionId: null, onCompleteOptionId: 'opt_done', onReopenOptionId: null });
		expect(unwrapErr(await configure.execute('cfg', { onStartTimerOptionId: null, onCompleteOptionId: null, onReopenOptionId: null, roundingIncrementMinutes: 0, minimumDeltaMinutes: 0 })).kind).toBe(
			'ValidationError'
		);
	});

	it('if the column of a rule disappears from GitHub, the rule is left without a target', async () => {
		const { app, workflow, config } = await setup();
		unwrap(await workflow('opt_doing', 'opt_techval', 'opt_techval'));
		const fewer = unwrap(combineAll([KanbanColumn.of('opt_todo', 'Todo'), KanbanColumn.of('opt_doing', 'In Progress')]));
		unwrap(await app.projectConfigs.update(unwrap((await config()).refreshColumns(fewer, app.clock.now()))));
		expect((await config()).workflow).toEqual({ onStartTimerOptionId: 'opt_doing', onCompleteOptionId: null, onReopenOptionId: null });
	});
});
