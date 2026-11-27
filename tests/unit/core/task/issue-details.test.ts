import { describe, expect, it } from 'vitest';
import { IssueDetails } from '#core/domain/task/issue-details';
import { LinkedPullRequest } from '#core/domain/task/linked-pull-request';
import { PullRequestRef } from '#core/domain/task/github-refs';
import { aTask, at, GITHUB_IN_PROJECT, unwrap, unwrapErr } from '../../../support/fixtures';

const T1 = at('2026-11-23T10:00:00Z');
const details = (commentCount = 2) =>
	unwrap(IssueDetails.of({ labels: [{ name: 'bug', color: 'D73A4A' }], assignees: ['octo'], commentCount }));

function pr(updatedIso: string, checks: LinkedPullRequest['checks'], branch: string | null = 'fix/login') {
	return unwrap(
		LinkedPullRequest.create({
			ref: unwrap(PullRequestRef.of('acme/web', 7)),
			nodeId: 'PR_7',
			title: 'Fix',
			url: 'https://github.com/acme/web/pull/7',
			state: 'open',
			remoteUpdatedAt: at(updatedIso),
			branch,
			checks
		})
	);
}

describe('Contexto de GitHub de la issue', () => {
	it('normaliza el color de las labels y rechaza datos imposibles', () => {
		expect(details().labels).toEqual([{ name: 'bug', color: 'd73a4a' }]);
		expect(unwrapErr(IssueDetails.of({ labels: [{ name: 'x', color: 'red' }], assignees: [], commentCount: 0 })).field).toBe('issue.labels');
		expect(unwrapErr(IssueDetails.of({ labels: [], assignees: [], commentCount: -1 })).field).toBe('issue.commentCount');
	});

	it('cambiarlo emite un evento; volver a poner lo mismo no cambia nada', () => {
		const task = aTask({ github: GITHUB_IN_PROJECT });
		const updated = task.withIssueDetails(details(), T1);
		expect(updated.details.assignees).toEqual(['octo']);
		expect(updated.domainEvents.map((e) => e.type)).toEqual(['TaskIssueDetailsChanged']);
		const same = updated.clearEvents();
		expect(same.withIssueDetails(details(), T1)).toBe(same);
		expect(same.withIssueDetails(details(3), T1)).not.toBe(same);
	});
});

describe('Rama y checks de una PR', () => {
	it('unos checks nuevos actualizan la PR aunque GitHub no cambie su fecha', () => {
		const task = unwrap(aTask({ github: GITHUB_IN_PROJECT }).linkPullRequest(pr('2026-11-20T00:00:00Z', { state: 'pending', passed: 1, total: 3 }), T1)).clearEvents();
		const done = unwrap(task.linkPullRequest(pr('2026-11-20T00:00:00Z', { state: 'success', passed: 3, total: 3 }), T1));
		expect(done.linkedPullRequests[0]?.checks).toEqual({ state: 'success', passed: 3, total: 3 });
		expect(unwrap(done.clearEvents().linkPullRequest(pr('2026-11-20T00:00:00Z', { state: 'success', passed: 3, total: 3 }), T1))).toEqual(done.clearEvents());
	});

	it('datos más antiguos no pisan los guardados', () => {
		const task = unwrap(aTask({ github: GITHUB_IN_PROJECT }).linkPullRequest(pr('2026-11-20T00:00:00Z', null, 'feat/a'), T1)).clearEvents();
		expect(unwrap(task.linkPullRequest(pr('2026-11-19T00:00:00Z', null, 'feat/b'), T1))).toBe(task);
	});
});
