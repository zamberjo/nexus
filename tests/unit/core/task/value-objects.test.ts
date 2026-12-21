import { describe, expect, it } from 'vitest';
import { GitHubIssueId, RepositoryRef } from '#core/domain/task/github-refs';
import { KanbanColumn } from '#core/domain/task/kanban-column';
import { TaskTitle } from '#core/domain/task/task-title';
import { unwrap, unwrapErr } from '../../../support/fixtures';

describe('GitHub references', () => {
	it('repository: validates owner/name and compares ignoring case', () => {
		const repo = unwrap(RepositoryRef.parse('Acme/Web-App'));
		expect(repo.slug).toBe('Acme/Web-App');
		expect(repo.equals(unwrap(RepositoryRef.parse('acme/web-app')))).toBe(true);
		expect(unwrapErr(RepositoryRef.parse('acme')).kind).toBe('ValidationError');
		expect(unwrapErr(RepositoryRef.parse('-acme/web')).field).toBe('repository.owner');
	});

	it('issue: identity is repo + number (the nodeId does not count)', () => {
		const a = unwrap(GitHubIssueId.of({ repository: 'acme/web', number: 1, nodeId: 'I_a' }));
		const b = unwrap(GitHubIssueId.of({ repository: 'ACME/web', number: 1, nodeId: 'I_b' }));
		expect(a.equals(b)).toBe(true);
		expect(a.toString()).toBe('acme/web#1');
		expect(unwrapErr(GitHubIssueId.of({ repository: 'acme/web', number: 0, nodeId: 'x' })).field).toBe('issueNumber');
	});
});

describe('KanbanColumn and TaskTitle', () => {
	it('a column is the same option even if its name changes', () => {
		expect(unwrap(KanbanColumn.of('o1', 'Todo')).equals(unwrap(KanbanColumn.of('o1', 'Backlog')))).toBe(true);
		expect(unwrapErr(KanbanColumn.of(' ', 'Todo')).field).toBe('kanbanColumn.optionId');
	});

	it('the title is normalised and respects the GitHub limit', () => {
		expect(unwrap(TaskTitle.of('  a \n b ')).value).toBe('a b');
		expect(unwrapErr(TaskTitle.of('x'.repeat(257))).kind).toBe('ValidationError');
	});
});
