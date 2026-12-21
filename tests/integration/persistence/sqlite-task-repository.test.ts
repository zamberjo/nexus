import { beforeEach, describe, expect, it } from 'vitest';
import { SearchQuery, TitleContainsSpec } from '#core/domain/task/search-query';
import { TaskFactory } from '#core/domain/task/task-factory';
import { TaskTitle } from '#core/domain/task/task-title';
import { ByProjectConfigSpec, ByTaskIdsSpec, OpenTaskSpec } from '#core/domain/task/task-specifications';
import { GitHubIssueId } from '#core/domain/task/github-refs';
import { DomainEventLog } from '#infrastructure/persistence/sqlite/domain-event-log';
import { SqliteTaskRepository } from '#infrastructure/persistence/sqlite/repositories/sqlite-task-repository';
import { translateTaskSpec } from '#infrastructure/persistence/sqlite/task-spec-sql';
import { NodeSqliteDatabase } from '../../support/node-sqlite';
import { testApp } from '../../support/app';
import { aTask, at, day, FixedClock, GITHUB_IN_PROJECT, SequentialIds, taskId, unwrap, unwrapErr } from '../../support/fixtures';

let db: NodeSqliteDatabase;
let repo: SqliteTaskRepository;

beforeEach(() => {
	db = NodeSqliteDatabase.inMemory();
	const factory = new TaskFactory(new SequentialIds('t'), new FixedClock(at('2026-11-01T09:00:00Z'), day('2026-11-01')));
	repo = new SqliteTaskRepository(db, factory, new DomainEventLog(new SequentialIds('evt'), 'device-1'));
});

const PR = {
	repository: 'acme/web',
	number: 7,
	nodeId: 'PR_7',
	title: 'Login form',
	url: 'https://github.com/acme/web/pull/7',
	state: 'in_review',
	remoteUpdatedAt: Date.parse('2026-11-02T10:00:00Z'),
	branch: null,
	checks: null
};

const linkedTask = (overrides = {}) =>
	aTask({
		id: 'linked',
		title: 'Configuración del login',
		github: GITHUB_IN_PROJECT,
		kanbanColumn: { optionId: 'opt-progress', name: 'In Progress' },
		priority: 'high',
		estimateMinutes: 90,
		dueDate: '2026-11-05',
		linkedPullRequests: [PR],
		...overrides
	});

const search = async (query: string) =>
	unwrap(await repo.findMatching(unwrap(SearchQuery.parse(query)).toSpecification())).map((t) => t.id.value);

describe('Task repository: save and read', () => {
	it('a task linked to GitHub comes back as it was saved, with its PRs', async () => {
		const task = linkedTask();
		unwrap(await repo.create(task));

		const loaded = unwrap(await repo.findById(task.id));
		expect(loaded).not.toBeNull();
		expect(loaded!.equals(task)).toBe(true);
		expect(loaded!.title.value).toBe('Configuración del login');
		expect(loaded!.github?.issue.repository.slug).toBe('acme/web');
		expect(loaded!.kanbanColumn?.name).toBe('In Progress');
		expect(loaded!.estimate?.minutes).toBe(90);
		expect(loaded!.dueDate?.iso).toBe('2026-11-05');
		expect(loaded!.linkedPullRequests.map((pr) => [pr.ref.number.value, pr.state])).toEqual([[7, 'in_review']]);
		expect(loaded!.domainEvents).toEqual([]);
	});

	it('the Nexus Project of the task is saved and, if it is no longer followed, becomes null', async () => {
		db.raw.exec(`INSERT INTO github_project_configs (id, owner_login, owner_type, project_number, project_node_id, title,
			status_field_id, created_at, updated_at) VALUES ('cfg-1', 'acme', 'organization', 7, 'PVT_7', 'Board', 'F', 0, 0)`);
		const task = aTask({ github: { ...GITHUB_IN_PROJECT, projectConfigId: 'cfg-1' } });
		unwrap(await repo.create(task));
		expect(unwrap(await repo.findById(task.id))?.github?.projectConfigId).toBe('cfg-1');

		db.raw.exec(`DELETE FROM github_project_configs WHERE id = 'cfg-1'`);
		const orphan = unwrap(await repo.findById(task.id))!;
		expect(orphan.github?.projectConfigId).toBeNull();
		expect(orphan.github?.projectItemId).toBe('PVTI_42');
	});

	it('a task that does not exist reads as null', async () => {
		expect(unwrap(await repo.findById(taskId('nope')))).toBeNull();
	});

	it('pending events are saved to the log in the same write', async () => {
		const factory = new TaskFactory(new SequentialIds('new'), new FixedClock(at('2026-11-03T08:00:00Z'), day('2026-11-03')));
		const task = unwrap(factory.create({ title: 'Nueva', priority: null, estimateMinutes: null, dueDate: null }));
		unwrap(await repo.create(task));

		const log = db.raw.prepare('SELECT aggregate_type, aggregate_id, event_type, device_id, occurred_at FROM domain_events').all();
		expect(log).toEqual([
			{ aggregate_type: 'Task', aggregate_id: 'new-1', event_type: 'TaskCreated', device_id: 'device-1', occurred_at: Date.parse('2026-11-03T08:00:00Z') }
		]);
	});

	it('creating the same task twice is a StorageError and rolls back the whole batch', async () => {
		const factory = new TaskFactory(new SequentialIds('dup'), new FixedClock(at('2026-11-03T08:00:00Z'), day('2026-11-03')));
		const task = unwrap(factory.create({ title: 'Duplicada', priority: null, estimateMinutes: null, dueDate: null }));
		unwrap(await repo.create(task));

		expect(unwrapErr(await repo.create(task)).kind).toBe('StorageError');
		expect(db.raw.prepare('SELECT count(*) AS n FROM domain_events').get()).toEqual({ n: 1 });
	});
});

describe('Task repository: update', () => {
	it('saves the transition, replaces the PRs and bumps the version', async () => {
		const task = linkedTask();
		unwrap(await repo.create(task));

		const completed = unwrap(task.complete(at('2026-11-04T12:00:00Z')));
		const withoutPr = completed.unlinkPullRequest(task.linkedPullRequests[0]!.ref, at('2026-11-04T12:00:00Z'));
		unwrap(await repo.update(withoutPr));

		const loaded = unwrap(await repo.findById(task.id))!;
		expect(loaded.isCompleted).toBe(true);
		expect(loaded.linkedPullRequests).toEqual([]);
		expect(db.raw.prepare('SELECT version FROM tasks WHERE id = ?').get('linked')).toEqual({ version: 2 });
		expect(db.raw.prepare('SELECT event_type FROM domain_events ORDER BY seq').all().map((r) => r.event_type)).toEqual([
			'TaskCompleted',
			'PullRequestUnlinked'
		]);
	});

	it('updating a missing task is NotFoundError, never an insert', async () => {
		const error = unwrapErr(await repo.update(unwrap(aTask().complete(at('2026-11-04T12:00:00Z')))));
		expect(error.kind).toBe('NotFoundError');
		expect(db.raw.prepare('SELECT count(*) AS n FROM tasks').get()).toEqual({ n: 0 });
		expect(db.raw.prepare('SELECT count(*) AS n FROM domain_events').get()).toEqual({ n: 0 });
	});

	it('a deleted task (tombstone) does not exist for the domain', async () => {
		unwrap(await repo.create(aTask()));
		db.raw.exec(`UPDATE tasks SET deleted_at = 1 WHERE id = 'task-1'`);
		expect(unwrap(await repo.findById(taskId('task-1')))).toBeNull();
		expect(unwrapErr(await repo.update(aTask({ title: 'x' }))).kind).toBe('NotFoundError');
	});
});

describe('Task repository: remove and restore', () => {
	const issue = () => unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 42, nodeId: 'I_kwDOA42' }));

	it('a removed task stops existing, but is found among the removed ones and keeps its time', async () => {
		const task = aTask({ github: GITHUB_IN_PROJECT });
		unwrap(await repo.create(task));
		db.raw.exec(`INSERT INTO time_entries (id, task_id, started_at, ended_at, source, created_at, updated_at)
			VALUES ('te-1', '${task.id.value}', 0, 60000, 'manual', 0, 0)`);
		unwrap(await repo.remove(task.remove('filtered out', at('2026-11-02T09:00:00Z'))));

		expect(unwrap(await repo.findById(task.id))).toBeNull();
		expect(unwrap(await repo.findByIssue(issue()))).toBeNull();
		expect(unwrap(await repo.findRemovedByIssue(issue()))?.id.equals(task.id)).toBe(true);
		expect(db.raw.prepare('SELECT count(*) AS n FROM time_entries').get()).toEqual({ n: 1 });
		expect(db.raw.prepare("SELECT payload FROM domain_events WHERE event_type = 'TaskRemoved'").get()).toEqual({
			payload: '{"reason":"filtered out"}'
		});
	});

	it('restoring brings it back with the changes; removing or restoring the wrong one is NotFoundError', async () => {
		const task = aTask({ github: GITHUB_IN_PROJECT });
		unwrap(await repo.create(task));
		expect(unwrapErr(await repo.restore(task)).kind).toBe('NotFoundError');
		unwrap(await repo.remove(task.remove('filtered out', at('2026-11-02T09:00:00Z'))));
		expect(unwrapErr(await repo.remove(task)).kind).toBe('NotFoundError');

		const later = at('2026-11-03T09:00:00Z');
		const restored = task.restore(later).rename(unwrap(TaskTitle.of('Otra vez aquí')), later);
		unwrap(await repo.restore(restored));
		expect(unwrap(await repo.findById(task.id))?.title.value).toBe('Otra vez aquí');
		expect(unwrap(await repo.findRemovedByIssue(issue()))).toBeNull();
	});
});

describe('Task repository: search', () => {
	beforeEach(async () => {
		unwrap(await repo.create(linkedTask()));
		unwrap(
			await repo.create(
				aTask({
					id: 'api',
					title: 'Rate limit',
					github: { repository: 'acme/api', issueNumber: 42, issueNodeId: 'I_api42', projectItemId: null, projectConfigId: null },
					completedAt: Date.parse('2026-11-02T00:00:00Z'),
					updatedAt: Date.parse('2026-11-02T00:00:00Z')
				})
			)
		);
		unwrap(await repo.create(aTask({ id: 'local', title: 'Revisar facturas' })));
	});

	it('finds an issue by repository ignoring case', async () => {
		const issue = unwrap(GitHubIssueId.of({ repository: 'ACME/Web', number: 42, nodeId: 'x' }));
		expect(unwrap(await repo.findByIssue(issue))?.id.value).toBe('linked');
	});

	it.each([
		['#42', ['api', 'linked']],
		['acme/api#42', ['api']],
		['pr:7', ['linked']],
		['repo:ACME/web', ['linked']],
		['is:done', ['api']],
		['is:open', ['linked', 'local']],
		['status:"in progress"', ['linked']],
		['configuracion', ['linked']],
		['is:open revisar', ['local']]
	])('"%s" returns %j', async (query, expected) => {
		expect(await search(query)).toEqual(expected);
	});

	it('correctly negates a spec SQL cannot translate (resolved in memory)', async () => {
		const spec = new TitleContainsSpec(['configuracion']).not().and(new OpenTaskSpec());
		expect(unwrap(await repo.findMatching(spec)).map((t) => t.id.value)).toEqual(['local']);
	});

	it('searches by a list of ids in SQL, without one parameter per id', async () => {
		const spec = new ByTaskIdsSpec([taskId('local'), taskId('api'), taskId('ghost')]);
		expect(translateTaskSpec(spec).exact).toBe(true);
		expect(unwrap(await repo.findMatching(spec)).map((t) => t.id.value)).toEqual(['api', 'local']);
		expect(unwrap(await repo.findMatching(new ByTaskIdsSpec([])))).toEqual([]);
	});

	it('a corrupt row is reported as a StorageError instead of breaking the read', async () => {
		db.raw.exec('PRAGMA ignore_check_constraints = ON');
		db.raw.exec(`UPDATE tasks SET priority = 'critical' WHERE id = 'local'`);
		const error = unwrapErr(await repo.findMatching(new OpenTaskSpec()));
		expect(error.kind).toBe('StorageError');
		expect(error.message).toContain('local');
	});
});

describe('Translating specs to SQL', () => {
	const translate = (query: string) => translateTaskSpec(unwrap(SearchQuery.parse(query)).toSpecification());

	it('GitHub, status and column-by-id specs are resolved fully in SQL', () => {
		expect(translate('acme/web#42 pr:7 is:done').exact).toBe(true);
	});

	it('the tasks of a Project are filtered fully in SQL', () => {
		expect(translateTaskSpec(new ByProjectConfigSpec('cfg-1'))).toEqual({ sql: 'tasks.gh_project_config_id = ?', params: ['cfg-1'], exact: true });
	});

	it('free text and column by name are finished in memory', () => {
		expect(translate('#42 login').exact).toBe(false);
		expect(translate('status:Todo').exact).toBe(false);
	});

	it('negating an inexact spec filters nothing in SQL', () => {
		const filter = translateTaskSpec(new TitleContainsSpec(['x']).not());
		expect(filter).toEqual({ sql: '1 = 1', params: [], exact: false });
	});
});

describe('Writing without overwriting a change made in the meantime', () => {
	it('updateIfUnchanged writes if nobody touched it since it was read', async () => {
		const app = testApp();
		const task = aTask({ id: 'u1' });
		unwrap(await app.tasks.create(task));
		const read = unwrap(await app.tasks.findById(task.id))!;
		const renamed = read.rename(unwrap(TaskTitle.of('Nuevo')), at('2026-11-05T10:00:00Z'));
		expect(unwrap(await app.tasks.updateIfUnchanged(renamed, read.updatedAt))).toBe(true);
		expect(unwrap(await app.tasks.findById(task.id))?.title.value).toBe('Nuevo');
	});

	it('and writes nothing if someone else changed it after it was read', async () => {
		const app = testApp();
		const task = aTask({ id: 'u2' });
		unwrap(await app.tasks.create(task));
		const read = unwrap(await app.tasks.findById(task.id))!;
		// Meanwhile, the user completes it.
		unwrap(await app.tasks.update(unwrap(read.complete(at('2026-11-05T09:00:00Z')))));
		const stale = read.rename(unwrap(TaskTitle.of('De la sincronización')), at('2026-11-05T10:00:00Z'));
		expect(unwrap(await app.tasks.updateIfUnchanged(stale, read.updatedAt))).toBe(false);
		const now = unwrap(await app.tasks.findById(task.id))!;
		expect(now.isCompleted).toBe(true);
		expect(now.title.value).not.toBe('De la sincronización');
	});
});
