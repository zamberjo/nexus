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

/** CI checks on the PR's last commit: overall state and how many passed out of how many. */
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
	/** Last update of the PR on GitHub, used to discard older payloads. */
	readonly remoteUpdatedAt: Instant;
	/** PR branch (`headRefName`); `null` if GitHub doesn't return it (deleted branch). */
	readonly branch: string | null;
	/** CI checks on the last commit; `null` if there are none. */
	readonly checks: PullRequestChecks | null;
}

/**
 * PR linked to a task's issue (through `closingIssuesReferences` or a
 * manual link). Lives inside the `Task` aggregate; its identity is `ref`
 * (repository + number).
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

	/** `true` if `other` describes the same PR with newer data than ours. */
	isSupersededBy(other: LinkedPullRequest): boolean {
		return this.equals(other) && other.remoteUpdatedAt.isAfter(this.remoteUpdatedAt);
	}

	/**
	 * `true` if `other` is the same PR with different data and is not older.
	 * Checks can change without GitHub moving the PR's date, so
	 * `isSupersededBy` is not enough.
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
