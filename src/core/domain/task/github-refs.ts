import { combine, err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import { ValueObject } from '../../shared/value-object';

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Repositorio de GitHub (`owner/name`). GitHub trata ambos segmentos sin
 * distinguir mayúsculas, así que la igualdad también: se conserva el texto
 * original para mostrarlo.
 */
export class RepositoryRef extends ValueObject<{ owner: string; name: string }> {
	private constructor(owner: string, name: string) {
		super({ owner, name });
	}

	static of(owner: string, name: string): Result<RepositoryRef, ValidationError> {
		if (!OWNER_RE.test(owner)) return err(new ValidationError('repository.owner', `invalid owner "${owner}"`));
		if (!REPO_RE.test(name) || name === '.' || name === '..') {
			return err(new ValidationError('repository.name', `invalid repository name "${name}"`));
		}
		return ok(new RepositoryRef(owner, name));
	}

	/** Acepta `owner/name`. */
	static parse(slug: string): Result<RepositoryRef, ValidationError> {
		const parts = slug.trim().split('/');
		if (parts.length !== 2) return err(new ValidationError('repository', `expected owner/name, got "${slug}"`));
		return RepositoryRef.of(parts[0]!, parts[1]!);
	}

	get owner(): string {
		return this.props.owner;
	}

	get name(): string {
		return this.props.name;
	}

	get slug(): string {
		return `${this.owner}/${this.name}`;
	}

	override equals(other: RepositoryRef | null): boolean {
		return other !== null && other.slug.toLowerCase() === this.slug.toLowerCase();
	}

	override toString(): string {
		return this.slug;
	}
}

function positiveInt(field: string, value: number): Result<number, ValidationError> {
	return Number.isSafeInteger(value) && value > 0
		? ok(value)
		: err(new ValidationError(field, `must be a positive integer, got ${value}`));
}

/** Número de issue dentro de un repositorio (`#123`). */
export class IssueNumber extends ValueObject<{ value: number }> {
	private constructor(value: number) {
		super({ value });
	}

	static of(value: number): Result<IssueNumber, ValidationError> {
		return positiveInt('issueNumber', value).map((v) => new IssueNumber(v));
	}

	get value(): number {
		return this.props.value;
	}

	override toString(): string {
		return `#${this.value}`;
	}
}

/**
 * Número de Pull Request. En GitHub issues y PRs comparten la secuencia de
 * numeración de un repositorio, pero son tipos distintos en el dominio para
 * no confundir un `#id` de issue con el de un PR.
 */
export class GitHubPrNumber extends ValueObject<{ value: number }> {
	private constructor(value: number) {
		super({ value });
	}

	static of(value: number): Result<GitHubPrNumber, ValidationError> {
		return positiveInt('prNumber', value).map((v) => new GitHubPrNumber(v));
	}

	get value(): number {
		return this.props.value;
	}

	override toString(): string {
		return `#${this.value}`;
	}
}

function nodeId(field: string, value: string): Result<string, ValidationError> {
	const trimmed = value.trim();
	return trimmed.length === 0 ? err(new ValidationError(field, 'cannot be empty')) : ok(trimmed);
}

/**
 * Identidad de una issue en GitHub: repositorio + número (lo que el usuario
 * escribe, `owner/repo#123`) junto con su `nodeId` GraphQL (lo que exige la API
 * para mutaciones). La igualdad se basa en repositorio + número.
 */
export class GitHubIssueId extends ValueObject<{ repository: RepositoryRef; number: IssueNumber; nodeId: string }> {
	private constructor(repository: RepositoryRef, number: IssueNumber, nodeIdValue: string) {
		super({ repository, number, nodeId: nodeIdValue });
	}

	static of(input: {
		repository: string;
		number: number;
		nodeId: string;
	}): Result<GitHubIssueId, ValidationError> {
		return combine([
			RepositoryRef.parse(input.repository),
			IssueNumber.of(input.number),
			nodeId('issue.nodeId', input.nodeId)
		]).map(([repo, num, id]) => new GitHubIssueId(repo, num, id));
	}

	get repository(): RepositoryRef {
		return this.props.repository;
	}

	get number(): IssueNumber {
		return this.props.number;
	}

	get nodeId(): string {
		return this.props.nodeId;
	}

	override equals(other: GitHubIssueId | null): boolean {
		return other !== null && this.repository.equals(other.repository) && this.number.equals(other.number);
	}

	override toString(): string {
		return `${this.repository.slug}${this.number.toString()}`;
	}
}

/** Referencia a un PR: repositorio + número. Identidad de `LinkedPullRequest`. */
export class PullRequestRef extends ValueObject<{ repository: RepositoryRef; number: GitHubPrNumber }> {
	private constructor(repository: RepositoryRef, number: GitHubPrNumber) {
		super({ repository, number });
	}

	static of(repository: string, number: number): Result<PullRequestRef, ValidationError> {
		return combine([RepositoryRef.parse(repository), GitHubPrNumber.of(number)]).map(
			([repo, num]) => new PullRequestRef(repo, num)
		);
	}

	get repository(): RepositoryRef {
		return this.props.repository;
	}

	get number(): GitHubPrNumber {
		return this.props.number;
	}

	override equals(other: PullRequestRef | null): boolean {
		return other !== null && this.repository.equals(other.repository) && this.number.equals(other.number);
	}

	override toString(): string {
		return `${this.repository.slug}${this.number.toString()}`;
	}
}

/**
 * Vínculo de una tarea con GitHub: la issue y, si la issue está añadida a un
 * GitHub Project v2, el id del item del proyecto (necesario para mover de
 * columna o escribir Custom Fields) y la configuración de Nexus de ese
 * Project (`projectConfigId`), que vale `null` si el Project ya no se sigue.
 * Agruparlos evita nulos correlacionados sueltos en la entidad.
 */
export class GitHubLink extends ValueObject<{
	issue: GitHubIssueId;
	projectItemId: string | null;
	projectConfigId: string | null;
}> {
	private constructor(issue: GitHubIssueId, projectItemId: string | null, projectConfigId: string | null) {
		super({ issue, projectItemId, projectConfigId });
	}

	static of(
		issue: GitHubIssueId,
		projectItemId: string | null,
		projectConfigId: string | null = null
	): Result<GitHubLink, ValidationError> {
		if (projectItemId === null) {
			return projectConfigId === null
				? ok(new GitHubLink(issue, null, null))
				: err(new ValidationError('projectConfigId', 'requires a project item'));
		}
		return combine([
			nodeId('projectItemId', projectItemId),
			projectConfigId === null ? ok<null, ValidationError>(null) : nodeId('projectConfigId', projectConfigId)
		]).map(([itemId, configId]) => new GitHubLink(issue, itemId, configId));
	}

	get projectConfigId(): string | null {
		return this.props.projectConfigId;
	}

	get issue(): GitHubIssueId {
		return this.props.issue;
	}

	get projectItemId(): string | null {
		return this.props.projectItemId;
	}

	get isInProject(): boolean {
		return this.projectItemId !== null;
	}
}
