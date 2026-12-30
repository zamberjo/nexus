import type { ProjectIteration } from './project-iterations';
import type { AsyncResult } from '../../shared/result';
import type { PullRequestState } from '../../domain/task/linked-pull-request';
import type {
	GitHubApiError,
	GitHubAuthError,
	GitHubNotConnectedError,
	GitHubRateLimitError,
	NetworkError,
	StorageError
} from '../../shared/errors';

/** Any failure talking to GitHub. `StorageError`: the token could not be read from the keychain. */
export type GitHubError =
	| NetworkError
	| GitHubRateLimitError
	| GitHubAuthError
	| GitHubNotConnectedError
	| GitHubApiError
	| StorageError;

/** User who owns the token. */
export interface GitHubViewer {
	readonly login: string;
	readonly name: string | null;
}

/** A Project v2 the token can see: the user's and those of their organizations. */
export interface GitHubProjectSummary {
	readonly nodeId: string;
	readonly number: number;
	readonly title: string;
	readonly ownerLogin: string;
	readonly ownerType: 'organization' | 'user';
	readonly closed: boolean;
}

/**
 * Projects that could be read, plus owners (user or organization) whose
 * Projects the token cannot see, e.g. a fine-grained PAT without Projects
 * permission in that organization.
 */
export interface GitHubProjectListing {
	readonly projects: readonly GitHubProjectSummary[];
	readonly inaccessibleOwners: readonly string[];
}

export interface GitHubSelectOption {
	readonly id: string;
	readonly name: string;
}

/** Project custom fields Nexus can use. Other types (text, date) are left out. */
export interface GitHubProjectFields {
	readonly project: GitHubProjectSummary;
	readonly singleSelectFields: readonly { readonly id: string; readonly name: string; readonly options: readonly GitHubSelectOption[] }[];
	readonly numberFields: readonly { readonly id: string; readonly name: string }[];
	readonly iterations: readonly ProjectIteration[];
}

/** PR that will close the issue on merge (`closedByPullRequestsReferences`). */
export interface GitHubPullRequest {
	readonly nodeId: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly number: number;
	readonly title: string;
	readonly url: string;
	readonly state: PullRequestState;
	readonly updatedAtEpochMs: number;
	readonly branch: string | null;
	/** Checks/CI of the last commit; `null` if it has none. */
	readonly checks: { readonly state: 'pending' | 'success' | 'failure'; readonly passed: number; readonly total: number } | null;
}

/** Issue behind a Project item, with what Nexus copies into the task. */
export interface GitHubProjectIssue {
	readonly nodeId: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly number: number;
	readonly title: string;
	readonly closed: boolean;
	readonly assignees: readonly string[];
	readonly labels: readonly { readonly name: string; readonly color: string }[];
	readonly commentCount: number;
	/** Last time the description was edited after creating the issue; `null` if never. */
	readonly descriptionEditedAtEpochMs: number | null;
	readonly descriptionEditor: string | null;
	readonly pullRequests: readonly GitHubPullRequest[];
}

/**
 * Project v2 item whose content is an issue. Drafts, PRs and items from
 * repositories the token cannot see are left out.
 */
export interface GitHubProjectItem {
	readonly itemId: string;
	readonly issue: GitHubProjectIssue;
	/** Value of each single-select field, by field id. */
	readonly singleSelectValues: Readonly<Record<string, string>>;
	/** Value of each number field, by field id. */
	readonly numberValues: Readonly<Record<string, number>>;
	/** Every field with a value (except the title), already as text: "Sprint 12", "Backend", "3.5". */
	readonly fieldValues: readonly { readonly fieldId: string; readonly name: string; readonly value: string }[];
	/**
	 * `false`: only what the light list carries (issue, state, assignees, fields);
	 * labels, comments and PRs come empty and must not be trusted.
	 */
	readonly detailed: boolean;
}

/** `other` is a reason GitHub may add later. */
export type HiddenCommentReason = 'resolved' | 'outdated' | 'off-topic' | 'duplicate' | 'spam' | 'abuse' | 'low-quality' | 'other';

/** A comment (or the description) of an issue, already rendered to HTML by GitHub. */
export interface GitHubComment {
	readonly author: string | null;
	readonly createdAtEpochMs: number;
	/** HTML GitHub renders from the markdown. Not sanitized: whoever renders it must sanitize it. */
	readonly bodyHtml: string;
	/** The markdown as written (for copying). */
	readonly markdown: string;
	readonly url: string;
	/**
	 * `comment`: plain comment. `review`: a PR review, with its verdict.
	 * `review_comment`: a review comment on a line of code, with its file.
	 */
	readonly kind: 'comment' | 'review' | 'review_comment';
	readonly reviewState: 'approved' | 'changes_requested' | 'commented' | 'dismissed' | null;
	readonly path: string | null;
	/** Why it is folded on GitHub: someone hid it, or its review thread is resolved or outdated. */
	readonly hidden: HiddenCommentReason | null;
}

/** Description and comments of an issue or PR. */
export interface GitHubIssueConversation {
	readonly description: GitHubComment;
	/** The most recent ones, oldest first. For a PR it includes its reviews and code comments. */
	readonly comments: readonly GitHubComment[];
	readonly totalComments: number;
}

/** Recent PR by the user (any repository), to link it to an issue. */
export interface RecentPullRequest {
	readonly nodeId: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly number: number;
	readonly title: string;
	readonly url: string;
	readonly state: PullRequestState;
	readonly updatedAtEpochMs: number;
	readonly closesAnIssue: boolean;
}

/** Port to GitHub. */
export interface GitHubPort {
	viewer(): AsyncResult<GitHubViewer, GitHubError>;
	listProjects(): AsyncResult<GitHubProjectListing, GitHubError>;
	/** Logins of the user and their organizations. */
	viewerOwners(): AsyncResult<readonly string[], GitHubError>;
	/** Project by owner and number; `null` if it doesn't exist (or GitHub hides it as if it didn't). */
	findProject(ownerType: 'organization' | 'user', ownerLogin: string, number: number): AsyncResult<GitHubProjectSummary | null, GitHubError>;
	/**
	 * Every issue item of the Project (paginates internally). Only those that
	 * pass `wanted` (checked against the light list) come with details. `null`
	 * if the Project doesn't exist.
	 */
	projectItems(projectNodeId: string, wanted?: (item: GitHubProjectItem) => boolean): AsyncResult<readonly GitHubProjectItem[] | null, GitHubError>;
	/** Writes a number custom field of an item (e.g. the tracked time). */
	setItemNumberField(projectNodeId: string, itemId: string, fieldId: string, value: number): AsyncResult<void, GitHubError>;
	/** Sets an option of a single-select custom field of an item (e.g. moving it to another column). */
	setItemSingleSelectField(projectNodeId: string, itemId: string, fieldId: string, optionId: string): AsyncResult<void, GitHubError>;
	/** Adds these people (logins) to the issue assignees, keeping the existing ones. */
	addAssignees(issueNodeId: string, logins: readonly string[]): AsyncResult<void, GitHubError>;
	removeAssignees(issueNodeId: string, logins: readonly string[]): AsyncResult<void, GitHubError>;
	/** Clears a custom field of an item (e.g. removing the estimate). */
	clearItemField(projectNodeId: string, itemId: string, fieldId: string): AsyncResult<void, GitHubError>;
	/** The viewer's most recent PRs (as author), from any repository, newest first. */
	recentPullRequests(): AsyncResult<readonly RecentPullRequest[], GitHubError>;
	/**
	 * Links the PR to issue `owner/repo#n` the way GitHub does: by appending
	 * "Closes owner/repo#n" to its description (unless it already says so). That
	 * shows it under the issue's "Development" and closes the issue on merge.
	 */
	linkPullRequestToIssue(pullRequestNodeId: string, issueReference: string): AsyncResult<void, GitHubError>;
	/** Description and latest comments of an issue; `null` if it doesn't exist or the token cannot see it. */
	issueConversation(issueNodeId: string): AsyncResult<GitHubIssueConversation | null, GitHubError>;
	/** `null` if the Project doesn't exist or the token cannot see it. */
	projectFields(projectNodeId: string): AsyncResult<GitHubProjectFields | null, GitHubError>;
}
