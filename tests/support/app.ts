import { TaskFactory } from '#core/domain/task/task-factory';
import { DomainEventLog } from '#infrastructure/persistence/sqlite/domain-event-log';
import { SqliteGitHubProjectConfigRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-github-project-config-repository';
import { SqliteDailyPlanRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-daily-plan-repository';
import { SqliteFixedBlockRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-fixed-block-repository';
import { SqliteTaskRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-task-repository';
import { SqliteTimeEntryRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-time-entry-repository';
import { SqlitePlanningSettings } from '#infrastructure/settings/sqlite-planning-settings';
import { NodeSqliteDatabase } from './node-sqlite';
import { at, day, SequentialIds, TestClock } from './fixtures';

/** Real repositories over an in-memory SQLite, with a controlled clock and ids. */
export function testApp(startIso = '2026-11-03T09:00:00Z') {
	const db = NodeSqliteDatabase.inMemory();
	const clock = new TestClock(at(startIso), day(startIso.slice(0, 10)));
	const ids = new SequentialIds('id');
	const events = new DomainEventLog(new SequentialIds('evt'), 'test-device');
	const factory = new TaskFactory(ids, clock);
	return {
		db,
		clock,
		ids,
		factory,
		tasks: new SqliteTaskRepository(db, factory, events),
		timeEntries: new SqliteTimeEntryRepository(db, events),
		plans: new SqliteDailyPlanRepository(db, events),
		settings: new SqlitePlanningSettings(db, clock),
		fixedBlocks: new SqliteFixedBlockRepository(db, clock),
		projectConfigs: new SqliteGitHubProjectConfigRepository(db, events)
	};
}
