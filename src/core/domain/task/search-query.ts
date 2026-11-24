import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { AnySpecification, Specification } from '../../shared/specification';
import { ValueObject } from '../../shared/value-object';
import { RepositoryRef } from './github-refs';
import type { Task } from './task';
import { ByIssueNumberSpec, ByPullRequestSpec, OpenTaskSpec } from './task-specifications';

export type CompletionFilter = 'open' | 'done';

interface SearchQueryProps extends Record<string, unknown> {
	readonly raw: string;
	readonly issueNumber: number | null;
	readonly prNumber: number | null;
	readonly repository: RepositoryRef | null;
	readonly column: string | null;
	readonly completion: CompletionFilter | null;
	readonly terms: readonly string[];
}

const MAX_LENGTH = 200;

/**
 * Consulta de la búsqueda instantánea / Command Palette. Sintaxis:
 *
 * | Entrada                  | Significado                              |
 * |--------------------------|------------------------------------------|
 * | `#123`                   | issue 123 (cualquier repo)               |
 * | `owner/repo#123`         | issue 123 de ese repo                    |
 * | `pr:45` / `pr#45`        | tareas con el PR 45 vinculado            |
 * | `repo:owner/repo`        | solo ese repositorio                     |
 * | `status:"In Progress"`   | columna del Kanban (por nombre)          |
 * | `is:open` / `is:done`    | estado de la tarea                       |
 * | resto                    | palabras que deben aparecer en el título |
 */
export class SearchQuery extends ValueObject<SearchQueryProps> {
	private constructor(props: SearchQueryProps) {
		super(props);
	}

	static parse(input: string): Result<SearchQuery, ValidationError> {
		const raw = input.trim();
		if (raw.length > MAX_LENGTH) return err(new ValidationError('search', `cannot exceed ${MAX_LENGTH} characters`));

		let issueNumber: number | null = null;
		let prNumber: number | null = null;
		let repository: RepositoryRef | null = null;
		let column: string | null = null;
		let completion: CompletionFilter | null = null;
		const terms: string[] = [];

		for (const token of tokenize(raw)) {
			const lower = token.toLowerCase();
			let m: RegExpExecArray | null;
			if ((m = /^#(\d+)$/.exec(token))) {
				issueNumber = Number(m[1]);
			} else if ((m = /^pr[:#](\d+)$/i.exec(token))) {
				prNumber = Number(m[1]);
			} else if ((m = /^([^\s/#]+\/[^\s/#]+)#(\d+)$/.exec(token))) {
				const repo = RepositoryRef.parse(m[1]!);
				if (repo.isErr()) return err(repo.error);
				repository = repo.value;
				issueNumber = Number(m[2]);
			} else if (lower.startsWith('repo:')) {
				const repo = RepositoryRef.parse(token.slice('repo:'.length));
				if (repo.isErr()) return err(repo.error);
				repository = repo.value;
			} else if (lower.startsWith('status:')) {
				column = unquote(token.slice('status:'.length));
			} else if (lower === 'is:open' || lower === 'is:done') {
				completion = lower === 'is:open' ? 'open' : 'done';
			} else {
				terms.push(foldText(token));
			}
		}

		return ok(new SearchQuery({ raw, issueNumber, prNumber, repository, column, completion, terms }));
	}

	get raw(): string {
		return this.props.raw;
	}
	get issueNumber(): number | null {
		return this.props.issueNumber;
	}
	get prNumber(): number | null {
		return this.props.prNumber;
	}
	get repository(): RepositoryRef | null {
		return this.props.repository;
	}
	get column(): string | null {
		return this.props.column;
	}
	get completion(): CompletionFilter | null {
		return this.props.completion;
	}
	get terms(): readonly string[] {
		return this.props.terms;
	}
	get isEmpty(): boolean {
		return this.props.raw.length === 0;
	}

	/** Traduce la consulta a una especificación componible (filtrable en memoria o en SQL). */
	toSpecification(): Specification<Task> {
		let spec: Specification<Task> = new AnySpecification<Task>();
		if (this.issueNumber !== null) spec = spec.and(new ByIssueNumberSpec(this.issueNumber, this.repository));
		else if (this.repository !== null) spec = spec.and(new ByRepositorySpec(this.repository));
		if (this.prNumber !== null) spec = spec.and(new ByPullRequestSpec(this.prNumber, this.repository));
		if (this.column !== null) spec = spec.and(new ByKanbanColumnNameSpec(this.column));
		if (this.completion !== null) {
			const open = new OpenTaskSpec();
			spec = spec.and(this.completion === 'open' ? open : open.not());
		}
		if (this.terms.length > 0) spec = spec.and(new TitleContainsSpec(this.terms));
		return spec;
	}
}

/** Tareas vinculadas a issues de un repositorio. */
export class ByRepositorySpec extends Specification<Task> {
	constructor(readonly repository: RepositoryRef) {
		super();
	}
	isSatisfiedBy(task: Task): boolean {
		return task.github !== null && task.github.issue.repository.equals(this.repository);
	}
}

/** Columna del Kanban por nombre visible (sin distinguir mayúsculas). */
export class ByKanbanColumnNameSpec extends Specification<Task> {
	constructor(readonly name: string) {
		super();
	}
	isSatisfiedBy(task: Task): boolean {
		return task.kanbanColumn !== null && foldText(task.kanbanColumn.name) === foldText(this.name);
	}
}

/** Todas las palabras aparecen en el título (sin distinguir mayúsculas ni tildes). */
export class TitleContainsSpec extends Specification<Task> {
	constructor(readonly terms: readonly string[]) {
		super();
	}
	isSatisfiedBy(task: Task): boolean {
		const title = foldText(task.title.value);
		return this.terms.every((term) => title.includes(term));
	}
}

/** Minúsculas y sin diacríticos: "Configuración" ≈ "configuracion". */
export function foldText(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase();
}

/** Separa por espacios respetando comillas: `status:"In Progress" foo` → 2 tokens. */
function tokenize(input: string): string[] {
	return input.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
}

function unquote(value: string): string {
	return value.replace(/^"(.*)"$/, '$1').trim();
}
