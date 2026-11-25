import { describe, expect, it } from 'vitest';
import { createNexus } from '#infrastructure/di/container';
import { NodeSqliteDatabase } from '../support/node-sqlite';
import { at, day, SequentialIds, TestClock, unwrap } from '../support/fixtures';

describe('Composition Root', () => {
	it('cablea los casos de uso de punta a punta sobre la misma base de datos', async () => {
		const db = NodeSqliteDatabase.inMemory();
		const nexus = unwrap(await createNexus({ db, clock: new TestClock(at('2026-11-03T09:00:00Z'), day('2026-11-03')), ids: new SequentialIds() }));

		const task = unwrap(await nexus.tasks.create.execute({ title: 'Demo', priority: 'high', estimateMinutes: 60, dueDate: null }));
		unwrap(await nexus.planning.schedule.execute({ date: null, taskIds: [task.id.value] }));
		unwrap(await nexus.timer.start.execute({ taskId: task.id.value, note: null }));

		const view = unwrap(await nexus.planning.dayView.execute(null));
		expect(view.tasks.map((t) => t.title.value)).toEqual(['Demo']);
		expect(view.runningEntry?.taskId.equals(task.id)).toBe(true);
		expect(db.raw.prepare('SELECT DISTINCT device_id FROM domain_events').all()).toEqual([{ device_id: nexus.deviceId }]);
	});

	it('el id del dispositivo se genera una vez y se conserva entre arranques', async () => {
		const db = NodeSqliteDatabase.inMemory();
		const clock = new TestClock(at('2026-11-03T09:00:00Z'), day('2026-11-03'));
		const first = unwrap(await createNexus({ db, clock, ids: new SequentialIds('a') }));
		const second = unwrap(await createNexus({ db, clock, ids: new SequentialIds('b') }));
		expect(first.deviceId).toBe('a-1');
		expect(second.deviceId).toBe('a-1');
	});
});
