import {
	AndSpecification,
	AnySpecification,
	NotSpecification,
	OrSpecification,
	type Specification
} from '#core/shared/specification';
import type { RepositoryRef } from '#core/domain/task/github-refs';
import type { Task } from '#core/domain/task/task';
import {
	ByIssueNumberSpec,
	ByKanbanStatusSpec,
	ByProjectConfigSpec,
	ByPullRequestSpec,
	ByTaskIdsSpec,
	OpenTaskSpec
} from '#core/domain/task/task-specifications';
import { ByRepositorySpec } from '#core/domain/task/search-query';
import type { SqlValue } from './sql-database';

/**
 * Condición SQL sobre la tabla `tasks` equivalente a una especificación.
 *
 * `exact = false` significa que la condición devuelve un superconjunto (en el
 * peor caso `1 = 1`) y el repositorio debe terminar de filtrar en memoria con
 * `spec.isSatisfiedBy`. Con un superconjunto basta para `AND` y `OR`; `NOT`
 * solo se traduce si su operando es exacto, porque negar un superconjunto
 * descartaría filas válidas.
 */
export interface SqlFilter {
	readonly sql: string;
	readonly params: readonly SqlValue[];
	readonly exact: boolean;
}

const EVERYTHING: SqlFilter = { sql: '1 = 1', params: [], exact: false };

export function translateTaskSpec(spec: Specification<Task>): SqlFilter {
	if (spec instanceof AnySpecification) return { sql: '1 = 1', params: [], exact: true };
	if (spec instanceof AndSpecification) return combine('AND', translateTaskSpec(spec.left), translateTaskSpec(spec.right));
	if (spec instanceof OrSpecification) return combine('OR', translateTaskSpec(spec.left), translateTaskSpec(spec.right));
	if (spec instanceof NotSpecification) {
		const inner = translateTaskSpec(spec.inner);
		return inner.exact ? { sql: `NOT (${inner.sql})`, params: inner.params, exact: true } : EVERYTHING;
	}
	if (spec instanceof OpenTaskSpec) return { sql: 'tasks.completed_at IS NULL', params: [], exact: true };
	if (spec instanceof ByTaskIdsSpec) {
		// json_each evita construir un IN (?, ?, …) con un parámetro por id.
		return { sql: 'tasks.id IN (SELECT value FROM json_each(?))', params: [JSON.stringify(spec.values)], exact: true };
	}
	if (spec instanceof ByProjectConfigSpec) return { sql: 'tasks.gh_project_config_id = ?', params: [spec.configId], exact: true };
	if (spec instanceof ByKanbanStatusSpec) return { sql: 'tasks.kanban_option_id = ?', params: [spec.optionId], exact: true };
	if (spec instanceof ByRepositorySpec) return { ...repositoryIs('tasks.gh_repo_owner', 'tasks.gh_repo_name', spec.repository), exact: true };
	if (spec instanceof ByIssueNumberSpec) {
		const repo = spec.repository === null ? null : repositoryIs('tasks.gh_repo_owner', 'tasks.gh_repo_name', spec.repository);
		return {
			sql: `tasks.gh_issue_number = ?${repo === null ? '' : ` AND ${repo.sql}`}`,
			params: [spec.number, ...(repo?.params ?? [])],
			exact: true
		};
	}
	if (spec instanceof ByPullRequestSpec) {
		const repo = spec.repository === null ? null : repositoryIs('p.repo_owner', 'p.repo_name', spec.repository);
		return {
			sql: `EXISTS (SELECT 1 FROM linked_pull_requests p WHERE p.task_id = tasks.id AND p.pr_number = ?${repo === null ? '' : ` AND ${repo.sql}`})`,
			params: [spec.number, ...(repo?.params ?? [])],
			exact: true
		};
	}
	// Specs sin equivalente fiel en SQL: `TitleContainsSpec` y `ByKanbanColumnNameSpec`
	// ignoran tildes (LIKE y NOCASE no), y las de planificación dependen de datos
	// en memoria. Se filtran después de leer.
	return EVERYTHING;
}

function combine(op: 'AND' | 'OR', left: SqlFilter, right: SqlFilter): SqlFilter {
	return { sql: `(${left.sql}) ${op} (${right.sql})`, params: [...left.params, ...right.params], exact: left.exact && right.exact };
}

/** GitHub no distingue mayúsculas en owner/repo, y sus nombres son ASCII: NOCASE es fiel. */
function repositoryIs(ownerColumn: string, nameColumn: string, repo: RepositoryRef): { sql: string; params: SqlValue[] } {
	return { sql: `${ownerColumn} = ? COLLATE NOCASE AND ${nameColumn} = ? COLLATE NOCASE`, params: [repo.owner, repo.name] };
}
