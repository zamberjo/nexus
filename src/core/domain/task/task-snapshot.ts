import type { Task } from './task';

/**
 * Representación plana (solo primitivos) de una `Task`. Es el contrato entre
 * el dominio y los adaptadores: SQLite, el futuro servidor de sync o un
 * export JSON mapean desde/hacia esta forma sin conocer los Value Objects.
 */
export interface TaskSnapshot {
	readonly id: string;
	readonly title: string;
	readonly github: {
		readonly repository: string;
		readonly issueNumber: number;
		readonly issueNodeId: string;
		readonly projectItemId: string | null;
		readonly projectConfigId: string | null;
	} | null;
	readonly kanbanColumn: { readonly optionId: string; readonly name: string } | null;
	readonly priority: string;
	readonly estimateMinutes: number | null;
	readonly dueDate: string | null;
	readonly linkedPullRequests: readonly LinkedPullRequestSnapshot[];
	readonly details: {
		readonly labels: readonly { readonly name: string; readonly color: string }[];
		readonly assignees: readonly string[];
		readonly commentCount: number;
		readonly fields: readonly { readonly name: string; readonly value: string }[];
	};
	readonly completedAt: number | null;
	readonly createdAt: number;
	readonly updatedAt: number;
}

export interface LinkedPullRequestSnapshot {
	readonly repository: string;
	readonly number: number;
	readonly nodeId: string;
	readonly title: string;
	readonly url: string;
	readonly state: string;
	readonly remoteUpdatedAt: number;
	readonly branch: string | null;
	readonly checks: { readonly state: string; readonly passed: number; readonly total: number } | null;
}

export function toTaskSnapshot(task: Task): TaskSnapshot {
	return {
		id: task.id.value,
		title: task.title.value,
		github:
			task.github === null
				? null
				: {
						repository: task.github.issue.repository.slug,
						issueNumber: task.github.issue.number.value,
						issueNodeId: task.github.issue.nodeId,
						projectItemId: task.github.projectItemId,
						projectConfigId: task.github.projectConfigId
					},
		kanbanColumn:
			task.kanbanColumn === null ? null : { optionId: task.kanbanColumn.optionId, name: task.kanbanColumn.name },
		priority: task.priority.level,
		estimateMinutes: task.estimate?.minutes ?? null,
		dueDate: task.dueDate?.iso ?? null,
		linkedPullRequests: task.linkedPullRequests.map((pr) => ({
			repository: pr.ref.repository.slug,
			number: pr.ref.number.value,
			nodeId: pr.nodeId,
			title: pr.title,
			url: pr.url,
			state: pr.state,
			remoteUpdatedAt: pr.remoteUpdatedAt.epochMs,
			branch: pr.branch,
			checks: pr.checks === null ? null : { ...pr.checks }
		})),
		details: {
			labels: task.details.labels.map((l) => ({ ...l })),
			assignees: [...task.details.assignees],
			commentCount: task.details.commentCount,
			fields: task.details.fields.map((f) => ({ ...f }))
		},
		completedAt: task.completedAt?.epochMs ?? null,
		createdAt: task.createdAt.epochMs,
		updatedAt: task.updatedAt.epochMs
	};
}
