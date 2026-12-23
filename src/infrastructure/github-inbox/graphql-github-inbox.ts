import { err, ok, type AsyncResult } from '#core/shared/result';
import { GitHubApiError } from '#core/shared/errors';
import type { GitHubError } from '#core/application/ports/github';
import type { GitHubInboxPort, GitHubNotificationThread, GitHubRelease, GitHubSearchItem, GitHubSearchPage } from '#core/application/ports/github-inbox';
import { dataOf, field, nodes } from '../github/graphql-github-adapter';
import type { GraphQLTransport } from '../github/graphql-transport';

const COMMON = `id number title url state createdAt updatedAt
        author { login }
        repository { nameWithOwner }
        labels(first: 10) { nodes { name color } }
        assignees(first: 10) { nodes { login } }
        comments(last: 1) { nodes { createdAt author { login } } }`;

const SEARCH_QUERY = `query InboxSearch($query: String!, $first: Int!) {
  search(query: $query, type: ISSUE, first: $first) {
    issueCount
    nodes {
      __typename
      ... on Issue {
        ${COMMON}
        timelineItems(last: 1, itemTypes: [ASSIGNED_EVENT]) { nodes { ... on AssignedEvent { createdAt actor { login } } } }
      }
      ... on PullRequest {
        ${COMMON}
        isDraft reviewDecision mergeable baseRefName
        latestOpinionatedReviews(last: 20) { nodes { state author { login } } }
        reviewRequests(first: 10) { nodes { requestedReviewer { __typename ... on User { login } ... on Team { combinedSlug } } } }
        reviewThreads(first: 50) { nodes { isResolved comments(last: 1) { nodes { author { login } } } } }
        closingIssuesReferences(first: 5) { nodes { number title url repository { nameWithOwner } } }
        commits(last: 1) {
          nodes { commit { statusCheckRollup { state contexts(first: 50) { nodes {
            __typename
            ... on CheckRun { name status conclusion }
            ... on StatusContext { context state }
          } } } } }
        }
      }
    }
  }
}`;

const RELEASES_QUERY = `query RepositoryReleases($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    releases(first: 10, orderBy: { field: CREATED_AT, direction: DESC }) {
      nodes { tagName name url publishedAt author { login } }
    }
  }
}`;

const ADD_COMMENT_MUTATION = `mutation AddComment($id: ID!, $body: String!) {
  addComment(input: { subjectId: $id, body: $body }) { clientMutationId }
}`;

const CLOSE_ISSUE_MUTATION = `mutation CloseIssue($id: ID!) {
  closeIssue(input: { issueId: $id }) { clientMutationId }
}`;

const CLOSE_PULL_REQUEST_MUTATION = `mutation ClosePullRequest($id: ID!) {
  closePullRequest(input: { pullRequestId: $id }) { clientMutationId }
}`;

const PASSED = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED']);
const FAILED = new Set(['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STARTUP_FAILURE', 'ERROR']);

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const time = (v: unknown): number | null => {
	const parsed = typeof v === 'string' ? Date.parse(v) : NaN;
	return Number.isNaN(parsed) ? null : parsed;
};

/** The GitHub Inbox: searches, releases and comments over GraphQL; notifications over REST (through Rust). */
export class GraphQLGitHubInbox implements GitHubInboxPort {
	constructor(private readonly transport: GraphQLTransport) {}

	async search(query: string, first: number): AsyncResult<GitHubSearchPage, GitHubError> {
		const body = await this.transport.request(SEARCH_QUERY, { query, first });
		return body.andThen(dataOf).map((data) => {
			const search = field(data, 'search');
			const total = field(search, 'issueCount');
			const items = nodes(search).flatMap((n) => {
				const item = toSearchItem(n);
				return item === null ? [] : [item];
			});
			return { total: typeof total === 'number' ? total : items.length, items };
		});
	}

	async notifications(sinceEpochMs: number): AsyncResult<readonly GitHubNotificationThread[] | null, GitHubError> {
		const since = new Date(sinceEpochMs).toISOString();
		const body = await this.transport.rest('GET', `/notifications?all=false&per_page=50&since=${encodeURIComponent(since)}`);
		// A fine-grained token cannot read notifications: GitHub answers 403 (or 404).
		if (body.isErr() && body.error.kind === 'GitHubApiError' && /^HTTP (403|404)\b/.test(body.error.message)) return ok(null);
		return body.andThen((list) => (Array.isArray(list) ? ok(list.flatMap((n) => toThread(n) ?? [])) : err(new GitHubApiError('unexpected notifications shape'))));
	}

	async markThreadDone(threadId: string): AsyncResult<void, GitHubError> {
		return (await this.transport.rest('DELETE', `/notifications/threads/${encodeURIComponent(threadId)}`)).map(() => undefined);
	}

	async muteThread(threadId: string): AsyncResult<void, GitHubError> {
		return (await this.transport.rest('PUT', `/notifications/threads/${encodeURIComponent(threadId)}/subscription`, { ignored: true })).map(() => undefined);
	}

	async releases(repository: string, sinceEpochMs: number): AsyncResult<readonly GitHubRelease[], GitHubError> {
		const [owner, name] = repository.split('/');
		const body = await this.transport.request(RELEASES_QUERY, { owner, name });
		return body.andThen(dataOf).map((data) =>
			nodes(field(field(data, 'repository'), 'releases')).flatMap((n) => {
				const tagName = str(field(n, 'tagName'));
				const url = str(field(n, 'url'));
				const at = time(field(n, 'publishedAt'));
				if (tagName === null || url === null || at === null || at < sinceEpochMs) return [];
				return [{ repository, tagName, name: str(field(n, 'name')) ?? '', url, author: str(field(field(n, 'author'), 'login')), publishedAtEpochMs: at }];
			})
		);
	}

	async comment(subjectNodeId: string, kind: 'issue' | 'pull_request', body: string, close: boolean): AsyncResult<void, GitHubError> {
		const added = await this.transport.request(ADD_COMMENT_MUTATION, { id: subjectNodeId, body });
		const checked = added.andThen(dataOf);
		if (checked.isErr()) return err(checked.error);
		if (!close) return ok(undefined);
		const closed = await this.transport.request(kind === 'issue' ? CLOSE_ISSUE_MUTATION : CLOSE_PULL_REQUEST_MUTATION, { id: subjectNodeId });
		return closed.andThen(dataOf).map(() => undefined);
	}
}

function toSearchItem(node: unknown): GitHubSearchItem | null {
	const type = field(node, '__typename');
	const nodeId = str(field(node, 'id'));
	const number = field(node, 'number');
	const title = str(field(node, 'title'));
	const url = str(field(node, 'url'));
	const repository = str(field(field(node, 'repository'), 'nameWithOwner'));
	const created = time(field(node, 'createdAt'));
	const updated = time(field(node, 'updatedAt'));
	if ((type !== 'Issue' && type !== 'PullRequest') || nodeId === null || typeof number !== 'number' || title === null || url === null || repository === null || created === null || updated === null) {
		return null;
	}
	const state = field(node, 'state');
	const lastComment = nodes(field(node, 'comments'))[0];
	const lastAt = time(field(lastComment, 'createdAt'));
	const assigned = nodes(field(node, 'timelineItems'))[0];
	const assignedAt = time(field(assigned, 'createdAt'));
	return {
		nodeId,
		kind: type === 'Issue' ? 'issue' : 'pull_request',
		repository,
		number,
		title,
		url,
		author: str(field(field(node, 'author'), 'login')),
		createdAtEpochMs: created,
		updatedAtEpochMs: updated,
		state: state === 'MERGED' ? 'merged' : state === 'CLOSED' ? 'closed' : 'open',
		labels: nodes(field(node, 'labels')).flatMap((l) => {
			const name = str(field(l, 'name'));
			const color = str(field(l, 'color'));
			return name === null || color === null ? [] : [{ name, color }];
		}),
		assignees: nodes(field(node, 'assignees')).flatMap((a) => str(field(a, 'login')) ?? []),
		lastComment: lastComment === undefined || lastAt === null ? null : { author: str(field(field(lastComment, 'author'), 'login')), atEpochMs: lastAt },
		assignment: assignedAt === null ? null : { by: str(field(field(assigned, 'actor'), 'login')), atEpochMs: assignedAt },
		pullRequest: type === 'PullRequest' ? toPullRequestState(node) : null
	};
}

function toPullRequestState(node: unknown): GitHubSearchItem['pullRequest'] {
	const author = str(field(field(node, 'author'), 'login'));
	const decision = field(node, 'reviewDecision');
	const mergeable = field(node, 'mergeable');
	const rollup = field(field(nodes(field(node, 'commits'))[0], 'commit'), 'statusCheckRollup');
	const contexts = nodes(field(rollup, 'contexts'));
	const outcome = (c: unknown) => str(field(c, 'conclusion')) ?? str(field(c, 'state'));
	const rollupState = str(field(rollup, 'state'));
	const failing = contexts.find((c) => FAILED.has(outcome(c) ?? ''));
	return {
		isDraft: field(node, 'isDraft') === true,
		reviewDecision: decision === 'CHANGES_REQUESTED' ? 'changes_requested' : decision === 'APPROVED' ? 'approved' : decision === 'REVIEW_REQUIRED' ? 'review_required' : null,
		verdicts: nodes(field(node, 'latestOpinionatedReviews')).flatMap((r): { reviewer: string; state: 'changes_requested' | 'approved' }[] => {
			const reviewer = str(field(field(r, 'author'), 'login'));
			const state = field(r, 'state');
			if (reviewer === null || (state !== 'CHANGES_REQUESTED' && state !== 'APPROVED')) return [];
			return [{ reviewer, state: state === 'APPROVED' ? 'approved' : 'changes_requested' }];
		}),
		mergeable: mergeable === 'MERGEABLE' ? 'mergeable' : mergeable === 'CONFLICTING' ? 'conflicting' : 'unknown',
		baseRef: str(field(node, 'baseRefName')) ?? 'main',
		checks:
			rollupState === null
				? null
				: {
						state: rollupState === 'SUCCESS' ? 'success' : rollupState === 'FAILURE' || rollupState === 'ERROR' ? 'failure' : 'pending',
						passed: contexts.filter((c) => PASSED.has(outcome(c) ?? '')).length,
						total: contexts.length,
						failing: failing === undefined ? null : (str(field(failing, 'name')) ?? str(field(failing, 'context')))
					},
		reviewRequests: nodes(field(node, 'reviewRequests')).flatMap((r): ({ login: string } | { team: string })[] => {
			const reviewer = field(r, 'requestedReviewer');
			const login = str(field(reviewer, 'login'));
			const team = str(field(reviewer, 'combinedSlug'));
			return login !== null ? [{ login }] : team !== null ? [{ team }] : [];
		}),
		linkedIssues: nodes(field(node, 'closingIssuesReferences')).flatMap((i) => {
			const number = field(i, 'number');
			const title = str(field(i, 'title'));
			const url = str(field(i, 'url'));
			const repository = str(field(field(i, 'repository'), 'nameWithOwner'));
			return typeof number === 'number' && title !== null && url !== null && repository !== null ? [{ repository, number, title, url }] : [];
		}),
		unansweredThreads: nodes(field(node, 'reviewThreads')).filter((t) => {
			if (field(t, 'isResolved') === true) return false;
			const last = str(field(field(nodes(field(t, 'comments'))[0], 'author'), 'login'));
			return last !== null && last.toLowerCase() !== author?.toLowerCase();
		}).length
	};
}

/** `https://api.github.com/repos/o/r/issues/12` (or `/pulls/12`) → `o/r#12`. */
function referenceOf(apiUrl: string | null): string | null {
	const match = apiUrl === null ? null : /\/repos\/([^/]+\/[^/]+)\/(?:issues|pulls)\/(\d+)$/.exec(apiUrl);
	return match === null ? null : `${match[1]}#${match[2]}`;
}

function toThread(n: unknown): GitHubNotificationThread | null {
	const id = field(n, 'id');
	const updated = time(field(n, 'updated_at'));
	const subject = field(n, 'subject');
	const repository = str(field(field(n, 'repository'), 'full_name'));
	const title = str(field(subject, 'title'));
	const type = str(field(subject, 'type'));
	if ((typeof id !== 'string' && typeof id !== 'number') || updated === null || repository === null || title === null || type === null) return null;
	return {
		threadId: String(id),
		reason: str(field(n, 'reason')) ?? 'subscribed',
		unread: field(n, 'unread') === true,
		updatedAtEpochMs: updated,
		lastReadAtEpochMs: time(field(n, 'last_read_at')),
		subject: { type, title, reference: referenceOf(str(field(subject, 'url'))) },
		repository
	};
}

