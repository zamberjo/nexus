import { Entity } from '../../shared/entity';
import type { DomainEvent } from '../../shared/domain-event';
import { err, ok, type Result } from '../../shared/result';
import { ValidationError } from '../../shared/errors';
import type { Instant } from '../../shared/time';
import type { PullRequestRef } from './github-refs';

export const PULL_REQUEST_STATES = ['draft', 'open', 'in_review', 'merged', 'closed'] as const;
export type PullRequestState = (typeof PULL_REQUEST_STATES)[number];

export function parsePullRequestState(raw: string): Result<PullRequestState, ValidationError> {
	const found = PULL_REQUEST_STATES.find((s) => s === raw);
	return found === undefined
		? err(new ValidationError('pullRequest.state', `must be one of ${PULL_REQUEST_STATES.join(', ')}`))
		: ok(found);
}

export const CHECKS_STATES = ['pending', 'success', 'failure'] as const;
export type ChecksState = (typeof CHECKS_STATES)[number];

/** Resumen de checks/CI del último commit de la PR: estado global y cuántos han pasado de cuántos. */
export interface PullRequestChecks {
	readonly state: ChecksState;
	readonly passed: number;
	readonly total: number;
}

export function parseChecks(raw: { state: string; passed: number; total: number }): Result<PullRequestChecks, ValidationError> {
	const state = CHECKS_STATES.find((s) => s === raw.state);
	if (state === undefined) return err(new ValidationError('pullRequest.checks', `unknown state "${raw.state}"`));
	const ints = Number.isSafeInteger(raw.passed) && Number.isSafeInteger(raw.total);
	if (!ints || raw.passed < 0 || raw.total < raw.passed) {
		return err(new ValidationError('pullRequest.checks', 'passed must be between 0 and total'));
	}
	return ok({ state, passed: raw.passed, total: raw.total });
}

export interface LinkedPullRequestProps {
	readonly ref: PullRequestRef;
	readonly nodeId: string;
	readonly title: string;
	readonly url: string;
	readonly state: PullRequestState;
	/** Última modificación del PR en GitHub, para descartar payloads más antiguos. */
	readonly remoteUpdatedAt: Instant;
	/** Rama de la PR (`headRefName`); `null` si GitHub no la da (rama borrada). */
	readonly branch: string | null;
	/** Checks/CI del último commit; `null` si no tiene. */
	readonly checks: PullRequestChecks | null;
}

/**
 * PR vinculado a la issue de una tarea (vía `closingIssuesReferences` o
 * enlace manual). Vive dentro del agregado `Task`; su identidad es `ref`
 * (repositorio + número).
 */
export class LinkedPullRequest extends Entity<PullRequestRef> {
	readonly domainEvents: readonly DomainEvent[] = [];

	private constructor(private readonly props: LinkedPullRequestProps) {
		super();
	}

	static create(props: LinkedPullRequestProps): Result<LinkedPullRequest, ValidationError> {
		if (props.nodeId.trim().length === 0) return err(new ValidationError('pullRequest.nodeId', 'cannot be empty'));
		if (props.title.trim().length === 0) return err(new ValidationError('pullRequest.title', 'cannot be empty'));
		if (!/^https:\/\//.test(props.url)) return err(new ValidationError('pullRequest.url', 'must be an https URL'));
		return ok(new LinkedPullRequest({ ...props, title: props.title.trim() }));
	}

	get id(): PullRequestRef {
		return this.props.ref;
	}
	get ref(): PullRequestRef {
		return this.props.ref;
	}
	get nodeId(): string {
		return this.props.nodeId;
	}
	get title(): string {
		return this.props.title;
	}
	get url(): string {
		return this.props.url;
	}
	get state(): PullRequestState {
		return this.props.state;
	}
	get remoteUpdatedAt(): Instant {
		return this.props.remoteUpdatedAt;
	}
	get branch(): string | null {
		return this.props.branch;
	}
	get checks(): PullRequestChecks | null {
		return this.props.checks;
	}

	get isActive(): boolean {
		return this.state === 'draft' || this.state === 'open' || this.state === 'in_review';
	}

	/** `true` si `other` describe el mismo PR con datos más recientes que los nuestros. */
	isSupersededBy(other: LinkedPullRequest): boolean {
		return this.equals(other) && other.remoteUpdatedAt.isAfter(this.remoteUpdatedAt);
	}

	/**
	 * `true` si `other` es el mismo PR con otros datos y no es más antiguo. Los
	 * checks pueden cambiar sin que GitHub mueva la fecha del PR, así que no
	 * basta con `isSupersededBy`.
	 */
	shouldBeReplacedBy(other: LinkedPullRequest): boolean {
		if (!this.equals(other) || other.remoteUpdatedAt.isBefore(this.remoteUpdatedAt)) return false;
		return other.remoteUpdatedAt.isAfter(this.remoteUpdatedAt) || !this.sameContent(other);
	}

	private sameContent(other: LinkedPullRequest): boolean {
		return (
			this.nodeId === other.nodeId &&
			this.title === other.title &&
			this.url === other.url &&
			this.state === other.state &&
			this.branch === other.branch &&
			JSON.stringify(this.checks) === JSON.stringify(other.checks)
		);
	}
}
