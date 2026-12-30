import type { ProjectIteration } from '#core/application/ports/project-iterations';
import { combineAll, err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { GitHubApiError } from '#core/shared/errors';
import type { GitHubComment, GitHubError, GitHubIssueConversation, GitHubPort, GitHubProjectFields, GitHubProjectItem, GitHubProjectListing, GitHubProjectSummary, GitHubPullRequest, GitHubSelectOption, GitHubViewer, HiddenCommentReason, RecentPullRequest } from '#core/application/ports/github';
import type { PullRequestState } from '#core/domain/task/linked-pull-request';
import type { GraphQLTransport } from './graphql-transport';

const VIEWER_QUERY = `query Viewer {
  viewer { login name }
}`;

const VIEWER_OWNERS_QUERY = `query ViewerOwners {
  viewer { login organizations(first: 100) { nodes { login } } }
}`;

const PROJECT_SUMMARY = `fragment ProjectSummary on ProjectV2 {
  id number title closed
  owner { __typename ... on Organization { login } ... on User { login } }
}`;

/** Up to 100 own Projects and 100 per organization: no pagination yet. */
const VIEWER_PROJECTS_QUERY = `query ViewerProjects {
  viewer {
    login
    projectsV2(first: 100) { nodes { ...ProjectSummary } }
    organizations(first: 100) { nodes { login projectsV2(first: 100) { nodes { ...ProjectSummary } } } }
  }
}
${PROJECT_SUMMARY}`;

const ORGANIZATION_PROJECT_QUERY = `query OrganizationProject($login: String!, $number: Int!) {
  owner: organization(login: $login) { projectV2(number: $number) { ...ProjectSummary } }
}
${PROJECT_SUMMARY}`;

const USER_PROJECT_QUERY = `query UserProject($login: String!, $number: Int!) {
  owner: user(login: $login) { projectV2(number: $number) { ...ProjectSummary } }
}
${PROJECT_SUMMARY}`;

const RECENT_PULL_REQUESTS_QUERY = `query RecentPullRequests {
  search(query: "is:pr author:@me sort:updated-desc", type: ISSUE, first: 100) {
    nodes {
      ... on PullRequest { id number title url state isDraft reviewDecision updatedAt repository { nameWithOwner } closingIssuesReferences { totalCount } }
    }
  }
}`;

const PULL_REQUEST_BODY_QUERY = `query PullRequestBody($id: ID!) {
  node(id: $id) { ... on PullRequest { id body } }
}`;

const UPDATE_PULL_REQUEST_BODY_MUTATION = `mutation UpdatePullRequestBody($id: ID!, $body: String!) {
  updatePullRequest(input: { pullRequestId: $id, body: $body }) { pullRequest { id } }
}`;

const ISSUE_CONVERSATION_QUERY = `query IssueConversation($id: ID!) {
  node(id: $id) {
    ... on Issue {
      url createdAt bodyHTML body
      author { login }
      comments(last: 30) {
        totalCount
        nodes { url createdAt bodyHTML body isMinimized minimizedReason author { login } }
      }
    }
    ... on PullRequest {
      url createdAt bodyHTML body
      author { login }
      comments(last: 30) {
        totalCount
        nodes { url createdAt bodyHTML body isMinimized minimizedReason author { login } }
      }
      reviews(last: 20) {
        totalCount
        nodes {
          url createdAt bodyHTML body state isMinimized minimizedReason author { login }
          comments(first: 20) { nodes { url createdAt bodyHTML body path isMinimized minimizedReason author { login } } }
        }
      }
      reviewThreads(last: 50) { nodes { isResolved isOutdated comments(first: 20) { nodes { url } } } }
    }
  }
}`;

/** An item's field values (column, estimate, time, and the rest for display). */
const FIELD_VALUES = `fieldValues(first: 50) {
            nodes {
              __typename
              ... on ProjectV2ItemFieldSingleSelectValue { optionId name field { ... on ProjectV2FieldCommon { id name dataType } } }
              ... on ProjectV2ItemFieldNumberValue { number field { ... on ProjectV2FieldCommon { id name dataType } } }
              ... on ProjectV2ItemFieldTextValue { text field { ... on ProjectV2FieldCommon { id name dataType } } }
              ... on ProjectV2ItemFieldDateValue { date field { ... on ProjectV2FieldCommon { id name dataType } } }
              ... on ProjectV2ItemFieldIterationValue { title field { ... on ProjectV2FieldCommon { id name dataType } } }
            }
          }`;

/**
 * Light list of every item: just enough to decide which ones are imported
 * (issue, state, assignees and fields). No PRs or checks, which are the heavy
 * part: in an organization's Project almost every item belongs to someone else.
 */
const PROJECT_ITEMS_QUERY = `query ProjectItems($id: ID!, $first: Int!, $after: String) {
  node(id: $id) {
    ... on ProjectV2 {
      items(first: $first, after: $after, orderBy: { field: POSITION, direction: ASC }) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id
          content {
            __typename
            ... on Issue {
              id number title state lastEditedAt
              editor { login }
              repository { nameWithOwner }
              assignees(first: 20) { nodes { login } }
            }
          }
          ${FIELD_VALUES}
        }
      }
    }
  }
}`;

/** Everything about the imported items, fetched by id. */
const ITEM_DETAILS_QUERY = `query ItemDetails($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on ProjectV2Item {
      id
      content {
        __typename
        ... on Issue {
          id number title state lastEditedAt
          editor { login }
          repository { nameWithOwner }
          assignees(first: 20) { nodes { login } }
          labels(first: 20) { nodes { name color } }
          comments { totalCount }
          closedByPullRequestsReferences(first: 5, includeClosedPrs: true) {
            nodes {
              id number title url state isDraft reviewDecision updatedAt headRefName
              repository { nameWithOwner }
              commits(last: 1) {
                nodes {
                  commit {
                    statusCheckRollup {
                      state
                      contexts {
                        checkRunCount
                        checkRunCountsByState { state count }
                        statusContextCount
                        statusContextCountsByState { state count }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
      ${FIELD_VALUES}
    }
  }
}`;

/**
 * Items per page in the light list, and per request in the details. If GitHub
 * cuts a query off as too heavy (502 or a 200 with no body), it is retried
 * with half as many, down to the minimum.
 */
const ITEMS_PAGE = 100;
const MIN_ITEMS_PAGE = 25;
const DETAILS_BATCH = 25;
const MIN_DETAILS_BATCH = 5;
/** Page cap: a Project with more items is truncated here. */
const MAX_ITEM_PAGES = 1000;

/** GitHub failed to serve a heavy query (after Rust's own retries). */
function isOverloaded(error: GitHubError): boolean {
	return error.kind === 'GitHubApiError' && /^HTTP (2\d\d|50[234])\b/.test(error.message);
}

const SET_ITEM_NUMBER_MUTATION = `mutation SetItemNumber($project: ID!, $item: ID!, $field: ID!, $value: Float!) {
  updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: { number: $value } }) {
    projectV2Item { id }
  }
}`;

const SET_ITEM_SINGLE_SELECT_MUTATION = `mutation SetItemSingleSelect($project: ID!, $item: ID!, $field: ID!, $option: String!) {
  updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: { singleSelectOptionId: $option } }) {
    projectV2Item { id }
  }
}`;

const CLEAR_ITEM_FIELD_MUTATION = `mutation ClearItemField($project: ID!, $item: ID!, $field: ID!) {
  clearProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field }) {
    projectV2Item { id }
  }
}`;

const USER_ID_QUERY = `query UserId($login: String!) {
  user(login: $login) { id }
}`;

const ADD_ASSIGNEES_MUTATION = `mutation AddAssignees($id: ID!, $ids: [ID!]!) {
  addAssigneesToAssignable(input: { assignableId: $id, assigneeIds: $ids }) { clientMutationId }
}`;

const REMOVE_ASSIGNEES_MUTATION = `mutation RemoveAssignees($id: ID!, $ids: [ID!]!) {
  removeAssigneesFromAssignable(input: { assignableId: $id, assigneeIds: $ids }) { clientMutationId }
}`;

const PROJECT_FIELDS_QUERY = `query ProjectFields($id: ID!) {
  node(id: $id) {
    ... on ProjectV2 {
      ...ProjectSummary
      fields(first: 100) {
        nodes {
          ... on ProjectV2FieldCommon { id name dataType }
          ... on ProjectV2SingleSelectField { options { id name } }
          ... on ProjectV2IterationField { configuration { iterations { title startDate duration } completedIterations { title startDate duration } } }
        }
      }
    }
  }
}
${PROJECT_SUMMARY}`;

/** `GitHubPort` over the GraphQL v4 API. Validates the shape of every response. */
export class GraphQLGitHubAdapter implements GitHubPort {
	constructor(private readonly transport: GraphQLTransport) {}

	async viewer(): AsyncResult<GitHubViewer, GitHubError> {
		const body = await this.transport.request(VIEWER_QUERY, {});
		return body.andThen(dataOf).andThen((data) => {
			const viewer = field(data, 'viewer');
			const login = field(viewer, 'login');
			const name = field(viewer, 'name');
			if (typeof login !== 'string' || (name !== null && typeof name !== 'string')) {
				return err(new GitHubApiError('unexpected viewer shape'));
			}
			return ok({ login, name });
		});
	}

	/** Without permission to list the organizations, GitHub answers with an error and `viewer.login` still there. */
	async viewerOwners(): AsyncResult<readonly string[], GitHubError> {
		const body = await this.transport.request(VIEWER_OWNERS_QUERY, {});
		return body.andThen((raw) => {
			const viewer = field(field(raw, 'data'), 'viewer');
			const logins = [field(viewer, 'login'), ...nodes(field(viewer, 'organizations')).map((o) => field(o, 'login'))].filter((l): l is string => typeof l === 'string');
			return logins.length > 0 ? ok(logins) : dataOf(raw).andThen(() => err(new GitHubApiError('unexpected viewer shape')));
		});
	}

	/**
	 * Tolerates partial responses: if the token cannot read an owner's
	 * Projects, GitHub returns `projectsV2: null` there plus an error with that
	 * `path`. That owner is recorded as inaccessible and the rest go on.
	 * An error anywhere else is still a `GitHubApiError`.
	 */
	async listProjects(): AsyncResult<GitHubProjectListing, GitHubError> {
		const body = await this.transport.request(VIEWER_PROJECTS_QUERY, {});
		return body.andThen((raw) => {
			const viewer = field(field(raw, 'data'), 'viewer');
			const inaccessible = new Set<string>();
			const unexpected: unknown[] = [];
			for (const error of errorList(raw)) {
				const owner = projectsOwnerAt(field(error, 'path'), viewer);
				if (owner === null) unexpected.push(error);
				else inaccessible.add(owner);
			}
			if (unexpected.length > 0) return dataOf({ errors: unexpected }).map(() => ({ projects: [], inaccessibleOwners: [] }));
			if (typeof field(viewer, 'login') !== 'string') return err(new GitHubApiError('unexpected viewer shape'));
			const own = nodes(field(viewer, 'projectsV2'));
			const orgs = nodes(field(viewer, 'organizations')).flatMap((org) => nodes(field(org, 'projectsV2')));
			return combineAll([...own, ...orgs].map(toSummary)).map((projects) => ({
				projects,
				inaccessibleOwners: [...inaccessible]
			}));
		});
	}

	/**
	 * GitHub answers an owner or number that does not exist with a `NOT_FOUND`
	 * error; that becomes `null`. Any other error (e.g. FORBIDDEN for missing
	 * permissions) is a `GitHubApiError` with its message.
	 */
	async findProject(
		ownerType: 'organization' | 'user',
		ownerLogin: string,
		number: number
	): AsyncResult<GitHubProjectSummary | null, GitHubError> {
		const query = ownerType === 'organization' ? ORGANIZATION_PROJECT_QUERY : USER_PROJECT_QUERY;
		const body = await this.transport.request(query, { login: ownerLogin, number });
		return body.andThen((raw) => {
			const errors = errorList(raw);
			if (errors.length > 0 && errors.every((e) => field(e, 'type') === 'NOT_FOUND')) return ok(null);
			return dataOf(raw).andThen((data) => {
				const project = field(field(data, 'owner'), 'projectV2');
				return project === null || project === undefined ? ok(null) : toSummary(project);
			});
		});
	}

	async projectItems(
		projectNodeId: string,
		wanted: (item: GitHubProjectItem) => boolean = () => true
	): AsyncResult<readonly GitHubProjectItem[] | null, GitHubError> {
		const listed = await this.listItems(projectNodeId);
		if (listed.isErr() || listed.value === null) return listed;
		const ids = listed.value.filter(wanted).map((i) => i.itemId);
		const details = await this.itemDetails(ids);
		if (details.isErr()) return err(details.error);
		return ok(listed.value.map((item) => details.value.get(item.itemId) ?? item));
	}

	/** Light list of every issue item (no details). */
	private async listItems(projectNodeId: string): AsyncResult<GitHubProjectItem[] | null, GitHubError> {
		const items: GitHubProjectItem[] = [];
		let after: string | null = null;
		let first = ITEMS_PAGE;
		for (let page = 0; page < MAX_ITEM_PAGES; page++) {
			const body = await this.transport.request(PROJECT_ITEMS_QUERY, { id: projectNodeId, first, after });
			const data = body.andThen(dataOf);
			if (data.isErr()) {
				if (isOverloaded(data.error) && first > MIN_ITEMS_PAGE) {
					first = Math.max(MIN_ITEMS_PAGE, Math.floor(first / 2));
					continue;
				}
				return err(data.error);
			}
			const connection = field(field(data.value, 'node'), 'items');
			if (connection === undefined || connection === null) return page === 0 ? ok(null) : err(new GitHubApiError('project disappeared while paging'));
			for (const node of nodes(connection)) {
				const item = toItem(node, false);
				if (item.isErr()) return err(item.error);
				if (item.value !== null) items.push(item.value);
			}
			const pageInfo = field(connection, 'pageInfo');
			const endCursor = field(pageInfo, 'endCursor');
			if (field(pageInfo, 'hasNextPage') !== true || typeof endCursor !== 'string') return ok(items);
			after = endCursor;
		}
		return ok(items);
	}

	/** Details (labels, comments, PRs with their checks) of items `ids`, in batches. */
	private async itemDetails(ids: readonly string[]): AsyncResult<Map<string, GitHubProjectItem>, GitHubError> {
		const byId = new Map<string, GitHubProjectItem>();
		let batch = DETAILS_BATCH;
		for (let start = 0; start < ids.length; ) {
			const chunk = ids.slice(start, start + batch);
			const body = await this.transport.request(ITEM_DETAILS_QUERY, { ids: chunk });
			const data = body.andThen(dataOf);
			if (data.isErr()) {
				if (isOverloaded(data.error) && batch > MIN_DETAILS_BATCH) {
					batch = Math.max(MIN_DETAILS_BATCH, Math.floor(batch / 2));
					continue;
				}
				return err(data.error);
			}
			for (const node of nodes(data.value)) {
				const item = toItem(node, true);
				if (item.isErr()) return err(item.error);
				if (item.value !== null) byId.set(item.value.itemId, item.value);
			}
			start += chunk.length;
		}
		return ok(byId);
	}

	setItemNumberField(projectNodeId: string, itemId: string, fieldId: string, value: number): AsyncResult<void, GitHubError> {
		return this.mutateItem(SET_ITEM_NUMBER_MUTATION, 'updateProjectV2ItemFieldValue', { project: projectNodeId, item: itemId, field: fieldId, value });
	}

	setItemSingleSelectField(projectNodeId: string, itemId: string, fieldId: string, optionId: string): AsyncResult<void, GitHubError> {
		return this.mutateItem(SET_ITEM_SINGLE_SELECT_MUTATION, 'updateProjectV2ItemFieldValue', {
			project: projectNodeId,
			item: itemId,
			field: fieldId,
			option: optionId
		});
	}

	clearItemField(projectNodeId: string, itemId: string, fieldId: string): AsyncResult<void, GitHubError> {
		return this.mutateItem(CLEAR_ITEM_FIELD_MUTATION, 'clearProjectV2ItemFieldValue', { project: projectNodeId, item: itemId, field: fieldId });
	}

	addAssignees(issueNodeId: string, logins: readonly string[]): AsyncResult<void, GitHubError> {
		return this.changeAssignees(ADD_ASSIGNEES_MUTATION, issueNodeId, logins);
	}

	removeAssignees(issueNodeId: string, logins: readonly string[]): AsyncResult<void, GitHubError> {
		return this.changeAssignees(REMOVE_ASSIGNEES_MUTATION, issueNodeId, logins);
	}

	/** Assignee mutations take user ids, so each login is resolved first. */
	private async changeAssignees(mutation: string, issueNodeId: string, logins: readonly string[]): AsyncResult<void, GitHubError> {
		if (logins.length === 0) return ok(undefined);
		const ids: string[] = [];
		for (const login of logins) {
			const body = await this.transport.request(USER_ID_QUERY, { login });
			const id = body.andThen(dataOf).map((data) => field(field(data, 'user'), 'id'));
			if (id.isErr()) return err(id.error);
			if (typeof id.value !== 'string') return err(new GitHubApiError(`unknown GitHub user ${login}`));
			ids.push(id.value);
		}
		const body = await this.transport.request(mutation, { id: issueNodeId, ids });
		return body.andThen(dataOf).map(() => undefined);
	}

	/** Mutation on a Project item that answers `{ <payload>: { projectV2Item { id } } }`. */
	private async mutateItem(mutation: string, payload: string, variables: Record<string, unknown>): AsyncResult<void, GitHubError> {
		const body = await this.transport.request(mutation, variables);
		return body.andThen(dataOf).andThen((data) =>
			typeof field(field(field(data, payload), 'projectV2Item'), 'id') === 'string'
				? ok(undefined)
				: err(new GitHubApiError(`unexpected ${payload} shape`))
		);
	}

	async recentPullRequests(): AsyncResult<readonly RecentPullRequest[], GitHubError> {
		const body = await this.transport.request(RECENT_PULL_REQUESTS_QUERY, {});
		return body.andThen(dataOf).map((data) =>
			nodes(field(data, 'search')).flatMap((node) => {
				const pr = toPullRequest({ ...(node as object), headRefName: null, commits: null });
				const closes = field(field(node, 'closingIssuesReferences'), 'totalCount');
				return pr === null
					? []
					: [{ nodeId: pr.nodeId, repository: pr.repository, number: pr.number, title: pr.title, url: pr.url, state: pr.state, updatedAtEpochMs: pr.updatedAtEpochMs, closesAnIssue: typeof closes === 'number' && closes > 0 }];
			})
		);
	}

	async linkPullRequestToIssue(pullRequestNodeId: string, issueReference: string): AsyncResult<void, GitHubError> {
		const read = await this.transport.request(PULL_REQUEST_BODY_QUERY, { id: pullRequestNodeId });
		const node = read.andThen(dataOf).map((data) => field(data, 'node'));
		if (node.isErr()) return err(node.error);
		// No node: the PR does not exist or the token cannot see it. `body` may be empty for a PR without a description.
		if (typeof field(node.value, 'id') !== 'string') return err(new GitHubApiError('pull request not found'));
		const body = field(node.value, 'body');
		const text = typeof body === 'string' ? body : '';
		const already = new RegExp(`\\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\\s+${issueReference.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\b`, 'i');
		if (already.test(text)) return ok(undefined);
		const next = `${text.trimEnd()}${text.trim() === '' ? '' : '\n\n'}Closes ${issueReference}`;
		const written = await this.transport.request(UPDATE_PULL_REQUEST_BODY_MUTATION, { id: pullRequestNodeId, body: next });
		return written.andThen(dataOf).andThen((data) =>
			typeof field(field(field(data, 'updatePullRequest'), 'pullRequest'), 'id') === 'string' ? ok(undefined) : err(new GitHubApiError('unexpected updatePullRequest shape'))
		);
	}

	async issueConversation(issueNodeId: string): AsyncResult<GitHubIssueConversation | null, GitHubError> {
		const body = await this.transport.request(ISSUE_CONVERSATION_QUERY, { id: issueNodeId });
		return body.andThen(dataOf).andThen((data) => {
			const node = field(data, 'node');
			if (node === null || node === undefined || field(node, 'bodyHTML') === undefined) return ok(null);
			const description = toComment(node);
			if (description === null) return err(new GitHubApiError('unexpected issue shape'));
			const comments = nodes(field(node, 'comments')).map(toComment).filter((c): c is GitHubComment => c !== null);
			const total = field(field(node, 'comments'), 'totalCount');
			// On a PR, reviews (with their decision) and their code comments, interleaved in order with the rest.
			const threads = threadStates(field(node, 'reviewThreads'));
			const reviews = nodes(field(node, 'reviews')).flatMap((r) => {
				const review = toComment(r);
				const inline = nodes(field(r, 'comments'))
					.map(toComment)
					.filter((c): c is GitHubComment => c !== null)
					.map((c): GitHubComment => ({ ...c, kind: 'review_comment', hidden: c.hidden ?? threads.get(c.url) ?? null }));
				const state = REVIEW_STATE[String(field(r, 'state'))] ?? null;
				// A "commented" review with no text only groups code comments: it is not shown on its own.
				const keep = review !== null && (review.markdown.trim() !== '' || (state !== null && state !== 'commented'));
				return [...(keep ? [{ ...review!, kind: 'review' as const, reviewState: state }] : []), ...inline];
			});
			const all = [...comments, ...reviews].sort((a, b) => a.createdAtEpochMs - b.createdAtEpochMs);
			const extra = reviews.length;
			return ok({ description, comments: all, totalComments: (typeof total === 'number' ? total : comments.length) + extra });
		});
	}

	async projectFields(projectNodeId: string): AsyncResult<GitHubProjectFields | null, GitHubError> {
		const body = await this.transport.request(PROJECT_FIELDS_QUERY, { id: projectNodeId });
		return body.andThen(dataOf).andThen((data) => {
			const node = field(data, 'node');
			// An id that is not a ProjectV2 returns `{}`: the fragments do not apply.
			if (node === null || node === undefined || field(node, 'id') === undefined) return ok(null);
			return toSummary(node).andThen((project) => {
				const singleSelectFields: { id: string; name: string; options: GitHubSelectOption[] }[] = [];
				const numberFields: { id: string; name: string }[] = [];
				const iterations: ProjectIteration[] = [];
				for (const f of nodes(field(node, 'fields'))) {
					const id = field(f, 'id');
					const name = field(f, 'name');
					const dataType = field(f, 'dataType');
					if (typeof id !== 'string' || typeof name !== 'string') continue;
					if (dataType === 'NUMBER') numberFields.push({ id, name });
					if (dataType === 'ITERATION') iterations.push(...toIterations(name, field(f, 'configuration')));
					if (dataType === 'SINGLE_SELECT') {
						const options = toOptions(field(f, 'options'));
						if (options.isErr()) return err(options.error);
						singleSelectFields.push({ id, name, options: options.value });
					}
				}
				return ok({ project, singleSelectFields, numberFields, iterations });
			});
		});
	}
}

function toIterations(fieldName: string, configuration: unknown): ProjectIteration[] {
	const lists = [field(configuration, 'completedIterations'), field(configuration, 'iterations')];
	return lists
		.flatMap((list): unknown[] => (Array.isArray(list) ? list : []))
		.flatMap((i) => {
			const title = field(i, 'title');
			const startDate = field(i, 'startDate');
			const days = field(i, 'duration');
			return typeof title === 'string' && typeof startDate === 'string' && typeof days === 'number' && days > 0 ? [{ fieldName, title, startDate, days }] : [];
		})
		.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

function toSummary(node: unknown): Result<GitHubProjectSummary, GitHubError> {
	const id = field(node, 'id');
	const number = field(node, 'number');
	const title = field(node, 'title');
	const closed = field(node, 'closed');
	const owner = field(node, 'owner');
	const ownerLogin = field(owner, 'login');
	const typename = field(owner, '__typename');
	if (
		typeof id !== 'string' ||
		typeof number !== 'number' ||
		typeof title !== 'string' ||
		typeof closed !== 'boolean' ||
		typeof ownerLogin !== 'string' ||
		(typename !== 'Organization' && typename !== 'User')
	) {
		return err(new GitHubApiError('unexpected project shape'));
	}
	return ok({ nodeId: id, number, title, closed, ownerLogin, ownerType: typename === 'Organization' ? 'organization' : 'user' });
}

/** Item with an issue, or `null` for a draft, a PR or an issue the token cannot see (`content: null`). */
function toItem(node: unknown, detailed: boolean): Result<GitHubProjectItem | null, GitHubError> {
	const itemId = field(node, 'id');
	const content = field(node, 'content');
	if (typeof itemId !== 'string') return err(new GitHubApiError('unexpected project item shape'));
	if (field(content, '__typename') !== 'Issue') return ok(null);
	const nodeId = field(content, 'id');
	const number = field(content, 'number');
	const title = field(content, 'title');
	const state = field(content, 'state');
	const repository = field(field(content, 'repository'), 'nameWithOwner');
	if (
		typeof nodeId !== 'string' ||
		typeof number !== 'number' ||
		typeof title !== 'string' ||
		(state !== 'OPEN' && state !== 'CLOSED') ||
		typeof repository !== 'string'
	) {
		return err(new GitHubApiError('unexpected issue shape'));
	}
	const assignees = nodes(field(content, 'assignees'))
		.map((a) => field(a, 'login'))
		.filter((login): login is string => typeof login === 'string');
	const singleSelectValues: Record<string, string> = {};
	const numberValues: Record<string, number> = {};
	const fieldValues: { fieldId: string; name: string; value: string }[] = [];
	for (const value of nodes(field(node, 'fieldValues'))) {
		const fieldId = field(field(value, 'field'), 'id');
		if (typeof fieldId !== 'string') continue;
		const optionId = field(value, 'optionId');
		const number = field(value, 'number');
		if (typeof optionId === 'string') singleSelectValues[fieldId] = optionId;
		if (typeof number === 'number') numberValues[fieldId] = number;
		const fieldName = field(field(value, 'field'), 'name');
		const text = displayValue(value);
		if (typeof fieldName === 'string' && field(field(value, 'field'), 'dataType') !== 'TITLE' && text !== null) fieldValues.push({ fieldId, name: fieldName, value: text });
	}
	const labels = nodes(field(content, 'labels')).flatMap((l) => {
		const name = field(l, 'name');
		const color = field(l, 'color');
		return typeof name === 'string' && typeof color === 'string' ? [{ name, color }] : [];
	});
	const editedAt = Date.parse(String(field(content, 'lastEditedAt')));
	const editor = field(field(content, 'editor'), 'login');
	const totalComments = field(field(content, 'comments'), 'totalCount');
	const commentCount = typeof totalComments === 'number' ? totalComments : 0;
	const pullRequests = nodes(field(content, 'closedByPullRequestsReferences'))
		.map(toPullRequest)
		.filter((pr): pr is GitHubPullRequest => pr !== null);
	return ok({
		itemId,
		issue: { nodeId, repository, number, title, closed: state === 'CLOSED', assignees, labels, commentCount, descriptionEditedAtEpochMs: Number.isNaN(editedAt) ? null : editedAt, descriptionEditor: typeof editor === 'string' ? editor : null, pullRequests },
		singleSelectValues,
		numberValues,
		fieldValues,
		detailed
	});
}

/**
 * Linked PR, or `null` if it lacks the expected shape (it is skipped: an odd
 * PR must not block syncing its issue). GitHub's state maps to Nexus's: draft,
 * open, in review (with a review decision), merged or closed.
 */
function toPullRequest(node: unknown): GitHubPullRequest | null {
	const nodeId = field(node, 'id');
	const number = field(node, 'number');
	const title = field(node, 'title');
	const url = field(node, 'url');
	const state = field(node, 'state');
	const updatedAt = field(node, 'updatedAt');
	const repository = field(field(node, 'repository'), 'nameWithOwner');
	if (
		typeof nodeId !== 'string' ||
		typeof number !== 'number' ||
		typeof title !== 'string' ||
		typeof url !== 'string' ||
		typeof updatedAt !== 'string' ||
		typeof repository !== 'string'
	) {
		return null;
	}
	const updatedAtEpochMs = Date.parse(updatedAt);
	if (Number.isNaN(updatedAtEpochMs)) return null;
	const mapped: PullRequestState | null =
		state === 'MERGED'
			? 'merged'
			: state === 'CLOSED'
				? 'closed'
				: state !== 'OPEN'
					? null
					: field(node, 'isDraft') === true
						? 'draft'
						: typeof field(node, 'reviewDecision') === 'string'
							? 'in_review'
							: 'open';
	if (mapped === null) return null;
	const branch = field(node, 'headRefName');
	return {
		nodeId,
		repository,
		number,
		title,
		url,
		state: mapped,
		updatedAtEpochMs,
		branch: typeof branch === 'string' ? branch : null,
		checks: toChecks(field(field(nodes(field(node, 'commits'))[0], 'commit'), 'statusCheckRollup'))
	};
}

/**
 * Check summary of the latest commit. GitHub gives an overall state and
 * per-state counts of CheckRuns and StatusContexts: success, neutral and
 * skipped all count as passed.
 */
function toChecks(rollup: unknown): GitHubPullRequest['checks'] {
	const state = field(rollup, 'state');
	if (typeof state !== 'string') return null;
	const contexts = field(rollup, 'contexts');
	const count = (key: string, passing: readonly string[]) => {
		const list = field(contexts, key);
		return Array.isArray(list)
			? list.reduce((sum: number, c) => {
					const n = field(c, 'count');
					return passing.includes(String(field(c, 'state'))) && typeof n === 'number' ? sum + n : sum;
				}, 0)
			: 0;
	};
	const number = (key: string) => {
		const n = field(contexts, key);
		return typeof n === 'number' ? n : 0;
	};
	const passed = count('checkRunCountsByState', ['SUCCESS', 'NEUTRAL', 'SKIPPED']) + count('statusContextCountsByState', ['SUCCESS']);
	const mapped = state === 'SUCCESS' ? 'success' : state === 'FAILURE' || state === 'ERROR' ? 'failure' : 'pending';
	return { state: mapped, passed, total: number('checkRunCount') + number('statusContextCount') };
}

function toOptions(value: unknown): Result<GitHubSelectOption[], GitHubError> {
	if (!Array.isArray(value)) return err(new GitHubApiError('single-select field without options'));
	const options: GitHubSelectOption[] = [];
	for (const o of value) {
		const id = field(o, 'id');
		const name = field(o, 'name');
		if (typeof id !== 'string' || typeof name !== 'string') return err(new GitHubApiError('unexpected option shape'));
		options.push({ id, name });
	}
	return ok(options);
}

/** Extracts `data` from a GraphQL response, or turns its `errors` list into a `GitHubApiError`. */
export function dataOf(body: unknown): Result<unknown, GitHubError> {
	const errors = field(body, 'errors');
	if (Array.isArray(errors) && errors.length > 0) {
		const messages = errors.map((e) => field(e, 'message')).filter((m) => typeof m === 'string');
		return err(new GitHubApiError(messages.join('; ') || 'GraphQL error'));
	}
	const data = field(body, 'data');
	return data === undefined || data === null ? err(new GitHubApiError('response without data')) : ok(data);
}

function errorList(body: unknown): unknown[] {
	const errors = field(body, 'errors');
	return Array.isArray(errors) ? errors : [];
}

/**
 * Owner whose Projects the `path` of a `ViewerProjects` error points at:
 * `viewer.projectsV2…` is the user and
 * `viewer.organizations.nodes[i].projectsV2…` is organization i. `null` if the
 * error is somewhere else.
 */
function projectsOwnerAt(path: unknown, viewer: unknown): string | null {
	if (!Array.isArray(path) || path[0] !== 'viewer') return null;
	if (path[1] === 'projectsV2') {
		const login = field(viewer, 'login');
		return typeof login === 'string' ? login : null;
	}
	if (path[1] === 'organizations' && path[2] === 'nodes' && typeof path[3] === 'number' && path[4] === 'projectsV2') {
		// Index into the raw list: `nodes()` drops nulls and would shift the positions.
		const orgs = field(field(viewer, 'organizations'), 'nodes');
		const org = Array.isArray(orgs) ? orgs[path[3]] : undefined;
		const orgLogin = field(org, 'login');
		return typeof orgLogin === 'string' ? orgLogin : null;
	}
	return null;
}

/** `nodes` of a GraphQL connection, or `[]` if it lacks that shape. */
export function nodes(connection: unknown): unknown[] {
	const list = field(connection, 'nodes');
	return Array.isArray(list) ? list.filter((n) => n !== null) : [];
}

export function field(value: unknown, key: string): unknown {
	return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}

/** Comment (or description) with its author; `null` if it lacks the expected shape. */
function toComment(node: unknown): GitHubComment | null {
	const html = field(node, 'bodyHTML');
	const url = field(node, 'url');
	const createdAt = field(node, 'createdAt');
	const login = field(field(node, 'author'), 'login');
	if (typeof html !== 'string' || typeof url !== 'string' || typeof createdAt !== 'string') return null;
	const at = Date.parse(createdAt);
	if (Number.isNaN(at)) return null;
	const markdown = field(node, 'body');
	const path = field(node, 'path');
	return {
		author: typeof login === 'string' ? login : null,
		createdAtEpochMs: at,
		bodyHtml: html,
		markdown: typeof markdown === 'string' ? markdown : '',
		url,
		kind: 'comment',
		reviewState: null,
		path: typeof path === 'string' ? path : null,
		hidden: field(node, 'isMinimized') === true ? hiddenReason(field(node, 'minimizedReason')) : null
	};
}

const HIDDEN_REASONS: readonly HiddenCommentReason[] = ['resolved', 'outdated', 'off-topic', 'duplicate', 'spam', 'abuse', 'low-quality'];

function hiddenReason(reason: unknown): HiddenCommentReason {
	const name = String(reason).toLowerCase().replace('_', '-');
	return HIDDEN_REASONS.find((r) => r === name) ?? 'other';
}

/** Resolved or outdated review threads, by the URL of each of their comments. */
function threadStates(threads: unknown): Map<string, HiddenCommentReason> {
	const states = new Map<string, HiddenCommentReason>();
	for (const thread of nodes(threads)) {
		const state = field(thread, 'isResolved') === true ? 'resolved' : field(thread, 'isOutdated') === true ? 'outdated' : null;
		if (state === null) continue;
		for (const comment of nodes(field(thread, 'comments'))) states.set(String(field(comment, 'url')), state);
	}
	return states;
}

/** A field value as text: the option, the number (without trailing decimals), the text, the date or the iteration. */
function displayValue(value: unknown): string | null {
	const number = field(value, 'number');
	if (typeof number === 'number') return String(Math.round(number * 100) / 100);
	for (const key of ['name', 'text', 'date', 'title']) {
		const text = field(value, key);
		if (typeof text === 'string' && text.trim() !== '') return text.trim();
	}
	return null;
}

const REVIEW_STATE: Record<string, GitHubComment['reviewState']> = {
	APPROVED: 'approved',
	CHANGES_REQUESTED: 'changes_requested',
	COMMENTED: 'commented',
	DISMISSED: 'dismissed'
};
