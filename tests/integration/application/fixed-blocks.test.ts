import { beforeEach, describe, expect, it } from 'vitest';
import { CreateTask } from '#core/application/tasks/create-task';
import { GetDayView, ProposeAutoSchedule } from '#core/application/planning/day-view';
import { AddFixedBlock, ListFixedBlocks, RemoveFixedBlock } from '#core/application/planning/fixed-blocks';
import { GetPlanRange } from '#core/application/planning/plan-range';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

/** A Tuesday, with 6 h of capacity. */
const TODAY = '2026-11-03';
const SATURDAY = '2026-11-07';

let app: ReturnType<typeof testApp>;
let add: AddFixedBlock;

beforeEach(() => {
	app = testApp();
	add = new AddFixedBlock(app.fixedBlocks, app.ids);
});

describe('Fixed blocks in the plan', () => {
	const meeting = { title: 'Reunión', weekdays: [1], startMinute: 600, endMinute: 840 };

	it('are taken off the capacity of their days, in the day and in the week', async () => {
		unwrap(await add.execute(meeting));
		const today = unwrap(await new GetDayView(app.tasks, app.plans, app.timeEntries, app.settings, app.fixedBlocks, app.clock).execute(null));
		expect([today.usage.reserved.minutes, today.usage.capacity.minutes, today.plan.capacity.available.minutes]).toEqual([240, 120, 360]);
		expect(today.fixedBlocks.map((b) => b.title)).toEqual(['Reunión']);
		const week = unwrap(await new GetPlanRange(app.tasks, app.plans, app.settings, app.fixedBlocks, app.clock).execute(TODAY, SATURDAY));
		expect(week.days.map((d) => d.usage.capacity.minutes)).toEqual([120, 360, 360, 360, 360]);
	});

	it('the proposal only fills what they leave free', async () => {
		const create = new CreateTask(app.factory, app.tasks);
		for (const [title, estimateMinutes] of [['Larga', 180], ['Corta', 90]] as const) unwrap(await create.execute({ title, priority: null, estimateMinutes, dueDate: null }));
		const propose = async () => unwrap(await new ProposeAutoSchedule(app.tasks, app.plans, app.settings, app.fixedBlocks, app.clock).execute(null));
		expect((await propose()).toSchedule).toHaveLength(2);
		unwrap(await add.execute(meeting));
		const proposal = await propose();
		expect([proposal.toSchedule.length, proposal.skipped.map((s) => s.reason), proposal.remainingAfter.minutes]).toEqual([1, ['does_not_fit'], 30]);
	});

	it('more reserved time than capacity leaves none, not a negative one', async () => {
		unwrap(await add.execute({ ...meeting, endMinute: 1200 }));
		const today = unwrap(await new GetDayView(app.tasks, app.plans, app.timeEntries, app.settings, app.fixedBlocks, app.clock).execute(null));
		expect(today.usage.capacity.minutes).toBe(0);
	});

	it('are listed by time and removed by id', async () => {
		const later = unwrap(await add.execute(meeting));
		unwrap(await add.execute({ title: 'Daily', weekdays: [0, 1], startMinute: 570, endMinute: 585 }));
		const list = new ListFixedBlocks(app.fixedBlocks);
		expect(unwrap(await list.execute()).map((b) => [b.title, b.weekdays])).toEqual([['Daily', [0, 1]], ['Reunión', [1]]]);
		const remove = new RemoveFixedBlock(app.fixedBlocks);
		unwrap(await remove.execute(later.id));
		expect(unwrap(await list.execute())).toHaveLength(1);
		expect(unwrapErr(await remove.execute(later.id)).kind).toBe('NotFoundError');
		expect(unwrapErr(await add.execute({ ...meeting, title: '' })).kind).toBe('ValidationError');
	});
});
