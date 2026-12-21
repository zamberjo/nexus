import { describe, expect, it } from 'vitest';
import { GitHubIssueId, GitHubLink, PullRequestRef } from '#core/domain/task/github-refs';
import { KanbanColumn } from '#core/domain/task/kanban-column';
import { IssueDetails } from '#core/domain/task/issue-details';
import { LinkedPullRequest, type PullRequestState } from '#core/domain/task/linked-pull-request';
import { TaskFactory } from '#core/domain/task/task-factory';
import { toTaskSnapshot } from '#core/domain/task/task-snapshot';
import { TaskTitle } from '#core/domain/task/task-title';
import { DurationMinutes } from '#core/domain/timetracking/duration-minutes';
import { aTask, at, day, FixedClock, GITHUB_IN_PROJECT, SequentialIds, unwrap, unwrapErr } from '../../../support/fixtures';

const T1 = at('2026-11-23T10:00:00Z');
const todo = unwrap(KanbanColumn.of('opt-todo', 'Todo'));
const inProgress = unwrap(KanbanColumn.of('opt-wip', 'In Progress'));

function pr(number: number, state: PullRequestState, updatedIso: string): LinkedPullRequest {
	return unwrap(
		LinkedPullRequest.create({
			ref: unwrap(PullRequestRef.of('acme/web', number)),
			nodeId: `PR_${number}`,
			title: `PR ${number}`,
			url: `https://github.com/acme/web/pull/${number}`,
			state,
			remoteUpdatedAt: at(updatedIso),
			branch: null,
			checks: null
		})
	);
}

describe('TaskFactory.create: creating local tasks', () => {
	const factory = new TaskFactory(new SequentialIds('task'), new FixedClock(T1, day('2026-11-23')));

	it('generates id and dates, normalises the title and emits TaskCreated', () => {
		const task = unwrap(factory.create({ title: '  Write   docs ', priority: 'high', estimateMinutes: 90, dueDate: null }));
		expect(task.id.value).toBe('task-1');
		expect(task.title.value).toBe('Write docs');
		expect(task.priority.level).toBe('high');
		expect(task.estimate?.minutes).toBe(90);
		expect(task.github).toBeNull();
		expect(task.createdAt.equals(T1)).toBe(true);
		expect(task.domainEvents.map((e) => e.type)).toEqual(['TaskCreated']);
	});

	it('fails with ValidationError if any input is invalid', () => {
		expect(unwrapErr(factory.create({ title: '', priority: null, estimateMinutes: null, dueDate: null })).field).toBe('title');
		expect(unwrapErr(factory.create({ title: 'x', priority: 'mega', estimateMinutes: null, dueDate: null })).field).toBe('priority');
		expect(unwrapErr(factory.create({ title: 'x', priority: null, estimateMinutes: -5, dueDate: null })).field).toBe('duration');
	});
});

describe('TaskFactory.reconstitute: invariants when reading from persistence', () => {
	it('snapshot → Task → snapshot is a lossless round trip with no events', () => {
		const original = aTask({
			github: GITHUB_IN_PROJECT,
			kanbanColumn: { optionId: 'opt-todo', name: 'Todo' },
			estimateMinutes: 120,
			dueDate: '2026-11-30',
			priority: 'urgent',
			linkedPullRequests: [
				{ repository: 'acme/web', number: 7, nodeId: 'PR_7', title: 'Fix', url: 'https://github.com/acme/web/pull/7', state: 'open', remoteUpdatedAt: 1, branch: null, checks: null }
			]
		});
		expect(original.domainEvents).toEqual([]);
		expect(aTask(toTaskSnapshot(original)).equals(original)).toBe(true);
		expect(toTaskSnapshot(aTask(toTaskSnapshot(original)))).toEqual(toTaskSnapshot(original));
	});

	it('rejects a Kanban column if the issue is not in a Project', () => {
		expect(() => aTask({ kanbanColumn: { optionId: 'o', name: 'Todo' } })).toThrow(/kanbanColumn/);
		expect(() =>
			aTask({ github: { ...GITHUB_IN_PROJECT, projectItemId: null }, kanbanColumn: { optionId: 'o', name: 'Todo' } })
		).toThrow(/kanbanColumn/);
	});

	it('rejects linked PRs on tasks without an issue, and duplicate PRs', () => {
		const prSnap = { repository: 'acme/web', number: 7, nodeId: 'PR_7', title: 'Fix', url: 'https://github.com/x', state: 'open', remoteUpdatedAt: 1, branch: null, checks: null };
		expect(() => aTask({ linkedPullRequests: [prSnap] })).toThrow(/linkedPullRequests/);
		expect(() =>
			aTask({ github: GITHUB_IN_PROJECT, linkedPullRequests: [prSnap, { ...prSnap, repository: 'ACME/Web' }] })
		).toThrow(/duplicates/);
	});
});

describe('Task: immutable transitions with events', () => {
	it('each change returns another instance, updates updatedAt and accumulates the event', () => {
		const task = aTask();
		const renamed = task.rename(unwrap(TaskTitle.of('New title')), T1);
		const estimated = renamed.estimateAs(unwrap(DurationMinutes.of(30)), T1);

		expect(task.title.value).toBe('Implement login');
		expect(estimated.title.value).toBe('New title');
		expect(estimated.estimate?.minutes).toBe(30);
		expect(estimated.updatedAt.equals(T1)).toBe(true);
		expect(estimated.domainEvents.map((e) => e.type)).toEqual(['TaskRenamed', 'TaskEstimated']);
		expect(estimated.equals(task)).toBe(true); // same identity
		expect(estimated.clearEvents().domainEvents).toEqual([]);
	});

	it('a change that changes nothing emits no events', () => {
		const task = aTask({ estimateMinutes: 30 });
		expect(task.estimateAs(unwrap(DurationMinutes.of(30)), T1)).toBe(task);
		expect(task.scheduleDueDate(null, T1)).toBe(task);
	});

	it('clearing the estimate (null) is not the same as estimating 0 minutes', () => {
		const task = aTask({ estimateMinutes: 30 });
		expect(task.estimateAs(null, T1).estimate).toBeNull();
		expect(task.estimateAs(DurationMinutes.ZERO, T1).estimate?.minutes).toBe(0);
	});

	it('updatedAt does not go back if the system clock goes backwards', () => {
		const task = aTask({ updatedAt: Date.parse('2026-11-30T00:00:00Z') });
		const renamed = task.rename(unwrap(TaskTitle.of('x')), T1);
		expect(renamed.updatedAt.toIso()).toBe('2026-11-30T00:00:00.000Z');
	});
});

describe('Task: completing and reopening', () => {
	it('complete sets completedAt and cannot be repeated; reopen reverts it', () => {
		const done = unwrap(aTask().complete(T1));
		expect(done.isCompleted).toBe(true);
		expect(unwrapErr(done.complete(T1)).kind).toBe('TaskAlreadyCompletedError');

		const reopened = unwrap(done.reopen(T1));
		expect(reopened.completedAt).toBeNull();
		expect(unwrapErr(reopened.reopen(T1)).kind).toBe('TaskNotCompletedError');
	});
});

describe('Task: Kanban column', () => {
	it('moves a task that is a Project item to another column', () => {
		const task = aTask({ github: GITHUB_IN_PROJECT, kanbanColumn: { optionId: 'opt-todo', name: 'Todo' } });
		const moved = unwrap(task.moveToColumn(inProgress, T1));
		expect(moved.kanbanColumn?.name).toBe('In Progress');
		expect(moved.domainEvents[0]).toMatchObject({
			type: 'TaskMovedToColumn',
			payload: { fromOptionId: 'opt-todo', toOptionId: 'opt-wip' }
		});
	});

	it('moving to the same column is not a change', () => {
		const task = aTask({ github: GITHUB_IN_PROJECT, kanbanColumn: { optionId: 'opt-todo', name: 'Todo' } });
		expect(unwrap(task.moveToColumn(todo, T1))).toBe(task);
	});

	it('the same option under another name (renamed on GitHub) stores the new name', () => {
		const task = aTask({ github: GITHUB_IN_PROJECT, kanbanColumn: { optionId: 'opt-todo', name: 'To do' } });
		expect(unwrap(task.moveToColumn(todo, T1)).kanbanColumn?.name).toBe('Todo');
	});

	it('fails if the task is local or its issue is not in a Project', () => {
		expect(unwrapErr(aTask().moveToColumn(todo, T1)).kind).toBe('TaskNotInProjectError');
		const notInProject = aTask({ github: { ...GITHUB_IN_PROJECT, projectItemId: null } });
		expect(unwrapErr(notInProject.moveToColumn(todo, T1)).kind).toBe('TaskNotInProjectError');
	});
});

describe('Task: mirror of a Project issue', () => {
	const issue = unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 42, nodeId: 'I_kwDOA42' }));
	const factory = new TaskFactory(new SequentialIds('t'), new FixedClock(T1, day('2026-11-02')));

	it('is born with its link, column and estimate; if closed, it is born completed', () => {
		const link = unwrap(GitHubLink.of(issue, 'PVTI_42', 'cfg-1'));
		const task = unwrap(
			factory.createFromIssue({ link, title: 'Arreglar login', column: todo, estimate: unwrap(DurationMinutes.of(90)), closed: true, details: IssueDetails.NONE })
		);
		expect(task.github?.projectConfigId).toBe('cfg-1');
		expect(task.kanbanColumn?.name).toBe('Todo');
		expect(task.estimate?.minutes).toBe(90);
		expect(task.completedAt?.epochMs).toBe(T1.epochMs);
		expect(task.domainEvents.map((e) => e.type)).toEqual(['TaskCreated']);
	});

	it('the Nexus Project requires a Project item', () => {
		expect(unwrapErr(GitHubLink.of(issue, null, 'cfg-1'))).toMatchObject({ kind: 'ValidationError', field: 'projectConfigId' });
	});

	it('relink moves a task linked to the issue onto its Project item', () => {
		const task = aTask({ github: { ...GITHUB_IN_PROJECT, projectItemId: null } });
		const inProject = unwrap(task.relink(unwrap(GitHubLink.of(issue, 'PVTI_42', 'cfg-1')), T1));
		expect(inProject.github?.projectItemId).toBe('PVTI_42');
		expect(inProject.domainEvents.map((e) => e.type)).toEqual(['TaskLinkedToIssue']);
		expect(unwrap(inProject.relink(unwrap(GitHubLink.of(issue, 'PVTI_42', 'cfg-1')), T1))).toBe(inProject);
	});

	it('relink does not switch issues or link a local task', () => {
		const other = unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 7, nodeId: 'I_7' }));
		expect(unwrapErr(aTask({ github: GITHUB_IN_PROJECT }).relink(unwrap(GitHubLink.of(other, null)), T1)).kind).toBe(
			'TaskAlreadyLinkedToIssueError'
		);
		expect(unwrapErr(aTask().relink(unwrap(GitHubLink.of(issue, null)), T1)).kind).toBe('TaskNotLinkedToIssueError');
	});
});

describe('Task: link to the issue and PRs', () => {
	it('a local task can be linked to an issue only once', () => {
		const issue = unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 9, nodeId: 'I_9' }));
		const link = unwrap(GitHubLink.of(issue, null));
		const linked = unwrap(aTask().linkToIssue(link, T1));
		expect(linked.github?.issue.toString()).toBe('acme/web#9');
		expect(unwrapErr(linked.linkToIssue(link, T1)).kind).toBe('TaskAlreadyLinkedToIssueError');
	});

	it('linking a known PR only updates it if the payload is newer', () => {
		const task = unwrap(aTask({ github: GITHUB_IN_PROJECT }).linkPullRequest(pr(7, 'open', '2026-11-20T00:00:00Z'), T1));

		const stale = unwrap(task.linkPullRequest(pr(7, 'merged', '2026-11-19T00:00:00Z'), T1));
		expect(stale).toBe(task);

		const merged = unwrap(task.linkPullRequest(pr(7, 'merged', '2026-11-22T00:00:00Z'), T1));
		expect(merged.linkedPullRequests).toHaveLength(1);
		expect(merged.linkedPullRequests[0]?.state).toBe('merged');
	});

	it('rejects PRs on tasks without an issue and allows unlinking', () => {
		expect(unwrapErr(aTask().linkPullRequest(pr(7, 'open', '2026-11-20T00:00:00Z'), T1)).kind).toBe(
			'TaskNotLinkedToIssueError'
		);
		const task = unwrap(aTask({ github: GITHUB_IN_PROJECT }).linkPullRequest(pr(7, 'open', '2026-11-20T00:00:00Z'), T1));
		const unlinked = task.unlinkPullRequest(unwrap(PullRequestRef.of('ACME/web', 7)), T1);
		expect(unlinked.linkedPullRequests).toEqual([]);
	});
});
