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

describe('TaskFactory.create: alta de tareas locales', () => {
	const factory = new TaskFactory(new SequentialIds('task'), new FixedClock(T1, day('2026-11-23')));

	it('genera id y fechas, normaliza el título y emite TaskCreated', () => {
		const task = unwrap(factory.create({ title: '  Write   docs ', priority: 'high', estimateMinutes: 90, dueDate: null }));
		expect(task.id.value).toBe('task-1');
		expect(task.title.value).toBe('Write docs');
		expect(task.priority.level).toBe('high');
		expect(task.estimate?.minutes).toBe(90);
		expect(task.github).toBeNull();
		expect(task.createdAt.equals(T1)).toBe(true);
		expect(task.domainEvents.map((e) => e.type)).toEqual(['TaskCreated']);
	});

	it('falla con ValidationError si algún dato no es válido', () => {
		expect(unwrapErr(factory.create({ title: '', priority: null, estimateMinutes: null, dueDate: null })).field).toBe('title');
		expect(unwrapErr(factory.create({ title: 'x', priority: 'mega', estimateMinutes: null, dueDate: null })).field).toBe('priority');
		expect(unwrapErr(factory.create({ title: 'x', priority: null, estimateMinutes: -5, dueDate: null })).field).toBe('duration');
	});
});

describe('TaskFactory.reconstitute: invariantes al leer de persistencia', () => {
	it('snapshot → Task → snapshot es una ida y vuelta sin pérdidas ni eventos', () => {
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

	it('rechaza una columna de Kanban si la issue no está en un Project', () => {
		expect(() => aTask({ kanbanColumn: { optionId: 'o', name: 'Todo' } })).toThrow(/kanbanColumn/);
		expect(() =>
			aTask({ github: { ...GITHUB_IN_PROJECT, projectItemId: null }, kanbanColumn: { optionId: 'o', name: 'Todo' } })
		).toThrow(/kanbanColumn/);
	});

	it('rechaza PRs vinculados en tareas sin issue y PRs duplicados', () => {
		const prSnap = { repository: 'acme/web', number: 7, nodeId: 'PR_7', title: 'Fix', url: 'https://github.com/x', state: 'open', remoteUpdatedAt: 1, branch: null, checks: null };
		expect(() => aTask({ linkedPullRequests: [prSnap] })).toThrow(/linkedPullRequests/);
		expect(() =>
			aTask({ github: GITHUB_IN_PROJECT, linkedPullRequests: [prSnap, { ...prSnap, repository: 'ACME/Web' }] })
		).toThrow(/duplicates/);
	});
});

describe('Task: transiciones inmutables con eventos', () => {
	it('cada cambio devuelve otra instancia, actualiza updatedAt y acumula el evento', () => {
		const task = aTask();
		const renamed = task.rename(unwrap(TaskTitle.of('New title')), T1);
		const estimated = renamed.estimateAs(unwrap(DurationMinutes.of(30)), T1);

		expect(task.title.value).toBe('Implement login');
		expect(estimated.title.value).toBe('New title');
		expect(estimated.estimate?.minutes).toBe(30);
		expect(estimated.updatedAt.equals(T1)).toBe(true);
		expect(estimated.domainEvents.map((e) => e.type)).toEqual(['TaskRenamed', 'TaskEstimated']);
		expect(estimated.equals(task)).toBe(true); // misma identidad
		expect(estimated.clearEvents().domainEvents).toEqual([]);
	});

	it('un cambio que no cambia nada no emite eventos', () => {
		const task = aTask({ estimateMinutes: 30 });
		expect(task.estimateAs(unwrap(DurationMinutes.of(30)), T1)).toBe(task);
		expect(task.scheduleDueDate(null, T1)).toBe(task);
	});

	it('quitar la estimación (null) es distinto de estimar 0 minutos', () => {
		const task = aTask({ estimateMinutes: 30 });
		expect(task.estimateAs(null, T1).estimate).toBeNull();
		expect(task.estimateAs(DurationMinutes.ZERO, T1).estimate?.minutes).toBe(0);
	});

	it('updatedAt no retrocede si el reloj del sistema va hacia atrás', () => {
		const task = aTask({ updatedAt: Date.parse('2026-11-30T00:00:00Z') });
		const renamed = task.rename(unwrap(TaskTitle.of('x')), T1);
		expect(renamed.updatedAt.toIso()).toBe('2026-11-30T00:00:00.000Z');
	});
});

describe('Task: completar y reabrir', () => {
	it('complete fija completedAt y no puede repetirse; reopen lo revierte', () => {
		const done = unwrap(aTask().complete(T1));
		expect(done.isCompleted).toBe(true);
		expect(unwrapErr(done.complete(T1)).kind).toBe('TaskAlreadyCompletedError');

		const reopened = unwrap(done.reopen(T1));
		expect(reopened.completedAt).toBeNull();
		expect(unwrapErr(reopened.reopen(T1)).kind).toBe('TaskNotCompletedError');
	});
});

describe('Task: columna del Kanban', () => {
	it('mueve de columna una tarea que es item de un Project', () => {
		const task = aTask({ github: GITHUB_IN_PROJECT, kanbanColumn: { optionId: 'opt-todo', name: 'Todo' } });
		const moved = unwrap(task.moveToColumn(inProgress, T1));
		expect(moved.kanbanColumn?.name).toBe('In Progress');
		expect(moved.domainEvents[0]).toMatchObject({
			type: 'TaskMovedToColumn',
			payload: { fromOptionId: 'opt-todo', toOptionId: 'opt-wip' }
		});
	});

	it('mover a la misma columna no es un cambio', () => {
		const task = aTask({ github: GITHUB_IN_PROJECT, kanbanColumn: { optionId: 'opt-todo', name: 'Todo' } });
		expect(unwrap(task.moveToColumn(todo, T1))).toBe(task);
	});

	it('la misma opción con otro nombre (renombrada en GitHub) guarda el nombre nuevo', () => {
		const task = aTask({ github: GITHUB_IN_PROJECT, kanbanColumn: { optionId: 'opt-todo', name: 'To do' } });
		expect(unwrap(task.moveToColumn(todo, T1)).kanbanColumn?.name).toBe('Todo');
	});

	it('falla si la tarea es local o su issue no está en un Project', () => {
		expect(unwrapErr(aTask().moveToColumn(todo, T1)).kind).toBe('TaskNotInProjectError');
		const notInProject = aTask({ github: { ...GITHUB_IN_PROJECT, projectItemId: null } });
		expect(unwrapErr(notInProject.moveToColumn(todo, T1)).kind).toBe('TaskNotInProjectError');
	});
});

describe('Task: espejo de una issue de un Project', () => {
	const issue = unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 42, nodeId: 'I_kwDOA42' }));
	const factory = new TaskFactory(new SequentialIds('t'), new FixedClock(T1, day('2026-11-02')));

	it('nace con su vínculo, columna y estimación; cerrada, nace completada', () => {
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

	it('el Project de Nexus exige item de Project', () => {
		expect(unwrapErr(GitHubLink.of(issue, null, 'cfg-1'))).toMatchObject({ kind: 'ValidationError', field: 'projectConfigId' });
	});

	it('relink pasa una tarea vinculada a la issue a su item de Project', () => {
		const task = aTask({ github: { ...GITHUB_IN_PROJECT, projectItemId: null } });
		const inProject = unwrap(task.relink(unwrap(GitHubLink.of(issue, 'PVTI_42', 'cfg-1')), T1));
		expect(inProject.github?.projectItemId).toBe('PVTI_42');
		expect(inProject.domainEvents.map((e) => e.type)).toEqual(['TaskLinkedToIssue']);
		expect(unwrap(inProject.relink(unwrap(GitHubLink.of(issue, 'PVTI_42', 'cfg-1')), T1))).toBe(inProject);
	});

	it('relink no cambia de issue ni vincula una tarea local', () => {
		const other = unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 7, nodeId: 'I_7' }));
		expect(unwrapErr(aTask({ github: GITHUB_IN_PROJECT }).relink(unwrap(GitHubLink.of(other, null)), T1)).kind).toBe(
			'TaskAlreadyLinkedToIssueError'
		);
		expect(unwrapErr(aTask().relink(unwrap(GitHubLink.of(issue, null)), T1)).kind).toBe('TaskNotLinkedToIssueError');
	});
});

describe('Task: vínculo con issue y PRs', () => {
	it('una tarea local puede vincularse una sola vez a una issue', () => {
		const issue = unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 9, nodeId: 'I_9' }));
		const link = unwrap(GitHubLink.of(issue, null));
		const linked = unwrap(aTask().linkToIssue(link, T1));
		expect(linked.github?.issue.toString()).toBe('acme/web#9');
		expect(unwrapErr(linked.linkToIssue(link, T1)).kind).toBe('TaskAlreadyLinkedToIssueError');
	});

	it('vincular un PR ya conocido solo lo actualiza si el payload es más reciente', () => {
		const task = unwrap(aTask({ github: GITHUB_IN_PROJECT }).linkPullRequest(pr(7, 'open', '2026-11-20T00:00:00Z'), T1));

		const stale = unwrap(task.linkPullRequest(pr(7, 'merged', '2026-11-19T00:00:00Z'), T1));
		expect(stale).toBe(task);

		const merged = unwrap(task.linkPullRequest(pr(7, 'merged', '2026-11-22T00:00:00Z'), T1));
		expect(merged.linkedPullRequests).toHaveLength(1);
		expect(merged.linkedPullRequests[0]?.state).toBe('merged');
	});

	it('no admite PRs en tareas sin issue y permite desvincular', () => {
		expect(unwrapErr(aTask().linkPullRequest(pr(7, 'open', '2026-11-20T00:00:00Z'), T1)).kind).toBe(
			'TaskNotLinkedToIssueError'
		);
		const task = unwrap(aTask({ github: GITHUB_IN_PROJECT }).linkPullRequest(pr(7, 'open', '2026-11-20T00:00:00Z'), T1));
		const unlinked = task.unlinkPullRequest(unwrap(PullRequestRef.of('ACME/web', 7)), T1);
		expect(unlinked.linkedPullRequests).toEqual([]);
	});
});
