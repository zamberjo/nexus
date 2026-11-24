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

export interface LinkedPullRequestProps {
	readonly ref: PullRequestRef;
	readonly nodeId: string;
	readonly title: string;
	readonly url: string;
	readonly state: PullRequestState;
	/** Última modificación del PR en GitHub, para descartar payloads más antiguos. */
	readonly remoteUpdatedAt: Instant;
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

	get isActive(): boolean {
		return this.state === 'draft' || this.state === 'open' || this.state === 'in_review';
	}

	/** `true` si `other` describe el mismo PR con datos más recientes que los nuestros. */
	isSupersededBy(other: LinkedPullRequest): boolean {
		return this.equals(other) && other.remoteUpdatedAt.isAfter(this.remoteUpdatedAt);
	}
}
