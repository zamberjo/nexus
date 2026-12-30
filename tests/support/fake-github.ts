import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * Fake GitHub for Vitest and the e2e suite: a local HTTP server that speaks like
 * the GraphQL v4 API for the parts Nexus uses. It doesn't really run GraphQL: it
 * recognises the operation by its name (`query Viewer { … }`) and answers with
 * the state the test has set up. It imports only from `node:*` so both runners
 * can use it.
 */
export interface FakeViewer {
	readonly login: string;
	readonly name: string | null;
}

export type FakeProjectField =
	| { readonly id: string; readonly name: string; readonly dataType: 'SINGLE_SELECT'; readonly options: readonly { id: string; name: string }[] }
	| { readonly id: string; readonly name: string; readonly dataType: 'NUMBER' | 'TEXT' | 'DATE' }
	| {
			readonly id: string;
			readonly name: string;
			readonly dataType: 'ITERATION';
			/** `startDate` as `YYYY-MM-DD` and `duration` in days. */
			readonly configuration?: {
				readonly iterations: readonly { readonly title: string; readonly startDate: string; readonly duration: number }[];
				readonly completedIterations: readonly { readonly title: string; readonly startDate: string; readonly duration: number }[];
			};
	  };

/** Project v2. Those owned by a `User` show up as the viewer's own; those owned by an `Organization`, under that organization. */
export interface FakeProject {
	readonly id: string;
	readonly number: number;
	readonly title: string;
	readonly owner: { readonly login: string; readonly type: 'User' | 'Organization' };
	readonly closed?: boolean;
	readonly fields: readonly FakeProjectField[];
}

export interface FakePullRequest {
	readonly id: string;
	readonly number: number;
	readonly title: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly state: 'OPEN' | 'CLOSED' | 'MERGED';
	readonly isDraft?: boolean;
	readonly reviewDecision?: 'REVIEW_REQUIRED' | 'CHANGES_REQUESTED' | 'APPROVED' | null;
	/** ISO 8601. */
	readonly updatedAt: string;
	readonly branch?: string;
	/** Checks of the last commit: GitHub's overall state and how many of how many pass. */
	readonly checks?: { readonly state: 'SUCCESS' | 'FAILURE' | 'PENDING'; readonly passed: number; readonly total: number };
}

export interface FakeIssue {
	readonly id: string;
	readonly number: number;
	readonly title: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly state?: 'OPEN' | 'CLOSED';
	readonly assignees?: readonly string[];
	/** PRs that will close the issue (`closedByPullRequestsReferences`). */
	readonly pullRequests?: readonly FakePullRequest[];
	readonly labels?: readonly { readonly name: string; readonly color: string }[];
	readonly comments?: number;
	/** Last edit of the description (ISO 8601). */
	readonly edited?: { readonly at: string; readonly by: string };
	/** Description already in HTML (like GitHub's `bodyHTML`) and its markdown (`body`). */
	readonly bodyHtml?: string;
	readonly body?: string;
	/** Comment thread, in HTML and in markdown. `minimized`: the reason it was hidden for. */
	readonly thread?: readonly { readonly author: string; readonly createdAt: string; readonly bodyHtml: string; readonly body?: string; readonly minimized?: string }[];
}

/** Project item: an issue, a draft, a PR or `null` (content the token can't see). */
export interface FakeProjectItem {
	readonly id: string;
	readonly content: ({ readonly type: 'Issue' } & FakeIssue) | { readonly type: 'DraftIssue'; readonly title: string } | { readonly type: 'PullRequest'; readonly id: string } | null;
	/** By field id: option id (single-select) or number. */
	readonly values?: Readonly<Record<string, string | number>>;
}

/** Issue or PR returned by the Inbox searches (`search(type: ISSUE)`). */
export interface FakeSearchItem {
	readonly type: 'Issue' | 'PullRequest';
	readonly id: string;
	readonly number: number;
	readonly title: string;
	/** `owner/name`. */
	readonly repository: string;
	readonly author?: string;
	/** ISO 8601; defaults to `updatedAt`. */
	readonly createdAt?: string;
	readonly updatedAt: string;
	readonly state?: 'OPEN' | 'CLOSED' | 'MERGED';
	readonly labels?: readonly { readonly name: string; readonly color: string }[];
	readonly assignees?: readonly string[];
	readonly lastComment?: { readonly author: string; readonly createdAt: string };
	readonly assignedBy?: string;
	readonly assignedAt?: string;
	readonly isDraft?: boolean;
	readonly reviewDecision?: 'REVIEW_REQUIRED' | 'CHANGES_REQUESTED' | 'APPROVED' | null;
	readonly mergeable?: 'MERGEABLE' | 'CONFLICTING' | 'UNKNOWN';
	readonly baseRefName?: string;
	/** Checks of the last commit: overall state and each check with its conclusion. */
	readonly checks?: { readonly state: 'SUCCESS' | 'FAILURE' | 'PENDING'; readonly runs: readonly { readonly name: string; readonly conclusion: string | null }[] };
	readonly reviewRequests?: readonly ({ readonly login: string } | { readonly team: string })[];
	/** Author of the last comment in each unresolved review thread. */
	readonly unresolvedThreadsLastBy?: readonly string[];
	/** Issues the PR closes (`closingIssuesReferences`). */
	readonly linkedIssues?: readonly { readonly repository: string; readonly number: number; readonly title: string }[];
	/** The PR's reviews, with their decision and their code comments. */
	readonly reviews?: readonly {
		readonly author: string;
		readonly state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED';
		readonly createdAt: string;
		readonly bodyHtml: string;
		readonly body?: string;
		readonly comments?: readonly { readonly path: string; readonly bodyHtml: string; readonly body?: string; readonly thread?: 'resolved' | 'outdated' }[];
	}[];
	readonly bodyHtml?: string;
	readonly body?: string;
	readonly thread?: readonly { readonly author: string; readonly createdAt: string; readonly bodyHtml: string; readonly body?: string; readonly minimized?: string }[];
}

/** A `GET /notifications` thread, shaped like the REST API. */
export interface FakeNotification {
	readonly id: string;
	readonly reason: string;
	readonly unread: boolean;
	readonly updatedAt: string;
	readonly subject: { readonly title: string; readonly type: 'Issue' | 'PullRequest' | 'Release'; readonly repository: string; readonly number?: number };
}

export interface FakeRelease {
	readonly tagName: string;
	readonly name: string;
	readonly publishedAt: string;
	readonly author?: string;
}

export interface RecordedRequest {
	readonly token: string | null;
	readonly operation: string | null;
	readonly variables: unknown;
}

export class FakeGitHub {
	readonly requests: RecordedRequest[] = [];
	private readonly tokens = new Map<string, FakeViewer>();
	private readonly projects: FakeProject[] = [];
	private readonly forbiddenOwners = new Set<string>();
	private readonly hiddenOrganizations = new Set<string>();
	private readonly items = new Map<string, FakeProjectItem[]>();
	/** The user's PRs returned by the search (most recent first) and their description. */
	readonly myPullRequests: (FakePullRequest & { body: string })[] = [];
	/**
	 * Inbox search results: the first entry whose `match` appears in the query
	 * gives its items (with none, the search comes back empty).
	 */
	readonly searches: { match: string; items: FakeSearchItem[] }[] = [];
	/** Releases per repo (`owner/name`), newest first. */
	readonly releases = new Map<string, FakeRelease[]>();
	/** Notifications (REST). With `notificationsForbidden`, `GET /notifications` answers 403 as it does for a fine-grained token. */
	readonly notifications: FakeNotification[] = [];
	notificationsForbidden = false;
	/** What was done to threads over REST: `done` (DELETE) or `muted` (PUT subscription). */
	readonly threadActions: { action: 'done' | 'muted'; threadId: string }[] = [];
	/** Posted comments (`addComment`) and what was closed (`closeIssue`/`closePullRequest`). */
	readonly comments: { subjectId: string; body: string }[] = [];
	readonly closed: string[] = [];
	appRelease: { readonly tag: string; readonly notesHtml: string; readonly file: { readonly name: string; readonly content: string; readonly sha256: string } } | null = null;
	/** Maximum items per page in `ProjectItems`, on top of the `first` the query asks for. */
	itemsPageSize = 100;
	/**
	 * When not null, a `ProjectItems` page with more items than this answers
	 * 200 with no body, as GitHub does when the query is too heavy.
	 */
	emptyResponseAbovePageSize: number | null = null;
	/** When not null, every request answers a rate-limit 403 until that time (epoch s). */
	rateLimitResetEpochSeconds: number | null = null;

	private constructor(private readonly server: Server) {}

	static async start(): Promise<FakeGitHub> {
		let fake: FakeGitHub | null = null;
		const server = createServer((req, res) => void fake!.handle(req, res));
		fake = new FakeGitHub(server);
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		return fake;
	}

	/** Starts on the port of `url` (that of another fake GitHub already stopped): simulates GitHub coming back after an outage. */
	static async startAt(url: string): Promise<FakeGitHub> {
		let fake: FakeGitHub | null = null;
		const server = createServer((req, res) => void fake!.handle(req, res));
		fake = new FakeGitHub(server);
		await new Promise<void>((resolve) => server.listen(Number(new URL(url).port), '127.0.0.1', resolve));
		return fake;
	}

	get url(): string {
		return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/graphql`;
	}

	/** Accepts `token`, owned by `viewer`. */
	acceptToken(token: string, viewer: FakeViewer): void {
		this.tokens.set(token, viewer);
	}

	addProject(project: FakeProject): void {
		this.projects.push(project);
	}

	/**
	 * The token can't read the Projects of `login` (an organization or the user
	 * themselves). GitHub then answers with partial data: `projectsV2: null` on
	 * that owner and a FORBIDDEN error with its `path`, as it does for a
	 * fine-grained PAT without Projects permission.
	 */
	forbidProjectsOf(login: string): void {
		this.forbiddenOwners.add(login);
	}

	/** Adds an issue (or other content) to the Project `projectId`. */
	addItem(projectId: string, item: FakeProjectItem): void {
		this.items.set(projectId, [...(this.items.get(projectId) ?? []), item]);
	}

	/** Moves a card within the Project (its manual position on GitHub). */
	moveItem(projectId: string, itemId: string, toIndex: number): void {
		const list = [...(this.items.get(projectId) ?? [])];
		const from = list.findIndex((i) => i.id === itemId);
		if (from === -1) throw new Error(`no item ${itemId}`);
		const [item] = list.splice(from, 1);
		list.splice(toIndex, 0, item!);
		this.items.set(projectId, list);
	}

	/** Current value of an item's field (what GitHub would show). */
	itemValue(itemId: string, fieldId: string): string | number | undefined {
		for (const list of this.items.values()) {
			const item = list.find((i) => i.id === itemId);
			if (item !== undefined) return item.values?.[fieldId];
		}
		return undefined;
	}

	/** Current assignees of the issue with that node id (what GitHub would show). */
	issueAssignees(issueNodeId: string): readonly string[] | undefined {
		for (const list of this.items.values()) {
			const item = list.find((i) => i.content?.type === 'Issue' && i.content.id === issueNodeId);
			if (item?.content?.type === 'Issue') return item.content.assignees ?? [];
		}
		return undefined;
	}

	/** Changes the options of a single-select field (adding, renaming or removing columns on GitHub). */
	setFieldOptions(projectId: string, fieldId: string, options: readonly { id: string; name: string }[]): void {
		const index = this.projects.findIndex((p) => p.id === projectId);
		const project = this.projects[index];
		if (project === undefined) throw new Error(`no project ${projectId}`);
		this.projects[index] = { ...project, fields: project.fields.map((f) => (f.id === fieldId ? { ...f, options } : f)) };
	}

	/** Replaces an already added item, e.g. to move it to another column or close its issue. */
	updateItem(itemId: string, change: (item: FakeProjectItem) => FakeProjectItem): void {
		for (const [projectId, list] of this.items) {
			this.items.set(projectId, list.map((item) => (item.id === itemId ? change(item) : item)));
		}
	}

	/**
	 * The organization isn't listed in `viewer.organizations`, but its Projects
	 * can be requested directly (`organization(login)`). This happens with a
	 * fine-grained PAT owned by the organization.
	 */
	hideOrganization(login: string): void {
		this.hiddenOrganizations.add(login);
	}

	revokeToken(token: string): void {
		this.tokens.delete(token);
	}

	private viewerProjects(viewer: FakeViewer): unknown {
		const errors: unknown[] = [];
		const connection = (login: string, path: readonly (string | number)[]) => {
			if (this.forbiddenOwners.has(login)) {
				errors.push({ type: 'FORBIDDEN', path, message: 'Resource not accessible by personal access token' });
				return null;
			}
			return { nodes: this.projects.filter((p) => p.owner.login === login).map((p) => projectNode(p, false)) };
		};
		const orgs = [
			...new Set(this.projects.filter((p) => p.owner.type === 'Organization').map((p) => p.owner.login))
		].filter((login) => !this.hiddenOrganizations.has(login));
		const data = {
			viewer: {
				login: viewer.login,
				projectsV2: connection(viewer.login, ['viewer', 'projectsV2']),
				organizations: {
					nodes: orgs.map((login, i) => ({ login, projectsV2: connection(login, ['viewer', 'organizations', 'nodes', i, 'projectsV2']) }))
				}
			}
		};
		return errors.length === 0 ? { data } : { data, errors };
	}

	/** `organization(login).projectV2(number)` or `user(login)…`, with the errors GitHub would give. */
	private ownerProject(type: 'Organization' | 'User', variables: unknown): unknown {
		const { login, number } = (variables ?? {}) as { login?: string; number?: number };
		const owned = this.projects.filter((p) => p.owner.type === type && p.owner.login.toLowerCase() === login?.toLowerCase());
		const knownOwner = owned.length > 0 || this.forbiddenOwners.has(login ?? '');
		if (!knownOwner) {
			return {
				data: { owner: null },
				errors: [{ type: 'NOT_FOUND', path: ['owner'], message: `Could not resolve to an ${type} with the login of '${login}'.` }]
			};
		}
		if (this.forbiddenOwners.has(login ?? '')) {
			return {
				data: { owner: { projectV2: null } },
				errors: [{ type: 'FORBIDDEN', path: ['owner', 'projectV2'], message: 'Resource not accessible by personal access token' }]
			};
		}
		const project = owned.find((p) => p.number === number);
		if (project === undefined) {
			return {
				data: { owner: { projectV2: null } },
				errors: [{ type: 'NOT_FOUND', path: ['owner', 'projectV2'], message: `Could not resolve to a ProjectV2 with the number ${number}.` }]
			};
		}
		return { data: { owner: { projectV2: projectNode(project, false) } } };
	}

	/** Notifications REST API: list, mark as done (DELETE) and mute (PUT subscription). */
	private handleRest(req: IncomingMessage, res: ServerResponse, token: string | null): void {
		if (token === null || !this.tokens.has(token)) return send(res, 401, { message: 'Bad credentials' });
		if (this.notificationsForbidden) return send(res, 403, { message: 'Resource not accessible by personal access token' });
		const path = req.url ?? '';
		const thread = /^\/notifications\/threads\/(\d+)(\/subscription)?$/.exec(path);
		if (req.method === 'GET' && (path === '/notifications' || path.startsWith('/notifications?'))) {
			return send(
				res,
				200,
				this.notifications.map((n) => ({
					id: n.id,
					reason: n.reason,
					unread: n.unread,
					updated_at: n.updatedAt,
					last_read_at: null,
					repository: { full_name: n.subject.repository },
					subject: {
						title: n.subject.title,
						type: n.subject.type,
						url:
							n.subject.number === undefined
								? null
								: `https://api.github.com/repos/${n.subject.repository}/${n.subject.type === 'PullRequest' ? 'pulls' : 'issues'}/${n.subject.number}`
					}
				}))
			);
		}
		if (thread !== null && req.method === 'DELETE' && thread[2] === undefined) {
			this.threadActions.push({ action: 'done', threadId: thread[1]! });
			res.writeHead(204);
			res.end();
			return;
		}
		if (thread !== null && req.method === 'PUT' && thread[2] !== undefined) {
			this.threadActions.push({ action: 'muted', threadId: thread[1]! });
			return send(res, 200, { subscribed: false, ignored: true });
		}
		return send(res, 404, { message: 'Not Found' });
	}

	stop(): Promise<void> {
		return new Promise((resolve) => this.server.close(() => resolve()));
	}

	private handleAppRelease(req: IncomingMessage, res: ServerResponse): void {
		const release = this.appRelease;
		if (release === null) return send(res, 404, { message: 'Not Found' });
		if (req.url?.startsWith('/releases/download/')) {
			res.writeHead(200, { 'content-type': 'application/octet-stream' });
			res.end(release.file.content);
			return;
		}
		return send(res, 200, {
			tag_name: release.tag,
			html_url: `https://github.com/zamberjo/nexus/releases/tag/${release.tag}`,
			body_html: release.notesHtml,
			assets: [{ name: release.file.name, browser_download_url: `${new URL(this.url).origin}/releases/download/${release.tag}/${release.file.name}`, digest: `sha256:${release.file.sha256}` }]
		});
	}

	private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
		// Not part of the user's GitHub activity: it isn't recorded in `requests`.
		if (req.url?.endsWith('/releases/latest') || req.url?.startsWith('/releases/download/')) return this.handleAppRelease(req, res);
		const chunks: Buffer[] = [];
		for await (const chunk of req) chunks.push(chunk as Buffer);
		const body = safeJson(Buffer.concat(chunks).toString('utf8')) as { query?: unknown; variables?: unknown } | null;
		const token = /^bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? null;
		// REST calls are recorded as "GET /notifications…".
		const operation =
			typeof body?.query === 'string' ? (/^\s*(?:query|mutation)\s+(\w+)/.exec(body.query)?.[1] ?? null) : req.url?.startsWith('/notifications') ? `${req.method} ${req.url.split('?')[0]}` : null;
		this.requests.push({ token, operation, variables: body?.variables ?? null });

		if (req.url?.startsWith('/notifications')) return this.handleRest(req, res, token);
		if (req.method !== 'POST' || body === null) return send(res, 400, { message: 'Problems parsing JSON' });
		if (this.rateLimitResetEpochSeconds !== null) {
			return send(res, 403, { message: 'API rate limit exceeded' }, {
				'x-ratelimit-remaining': '0',
				'x-ratelimit-reset': String(this.rateLimitResetEpochSeconds)
			});
		}
		const viewer = token === null ? undefined : this.tokens.get(token);
		if (viewer === undefined) return send(res, 401, { message: 'Bad credentials' });

		switch (operation) {
			case 'Viewer':
				return send(res, 200, { data: { viewer } });
			case 'ViewerOwners': {
				const organizations = [...new Set(this.projects.filter((p) => p.owner.type === 'Organization').map((p) => p.owner.login))];
				return send(res, 200, { data: { viewer: { login: viewer.login, organizations: { nodes: organizations.map((login) => ({ login })) } } } });
			}
			case 'ViewerProjects':
				return send(res, 200, this.viewerProjects(viewer));
			case 'OrganizationProject':
			case 'UserProject':
				return send(res, 200, this.ownerProject(operation === 'OrganizationProject' ? 'Organization' : 'User', body.variables));
			case 'ProjectItems': {
				const { id, after, first } = (body.variables ?? {}) as { id?: string; after?: string | null; first?: number };
				if (typeof first !== 'number') return send(res, 200, { errors: [{ message: 'Variable $first of type Int! was provided invalid value' }] });
				if (this.emptyResponseAbovePageSize !== null && first > this.emptyResponseAbovePageSize) {
					res.writeHead(200, { 'content-type': 'application/json', 'content-length': '0' });
					res.end();
					return;
				}
				const project = this.projects.find((p) => p.id === id);
				if (project === undefined) return send(res, 200, { data: { node: null } });
				const all = this.items.get(project.id) ?? [];
				const offset = after === null || after === undefined ? 0 : Number(after);
				const page = all.slice(offset, offset + Math.min(first, this.itemsPageSize));
				const next = offset + page.length;
				return send(res, 200, {
					data: {
						node: {
							items: {
								pageInfo: { hasNextPage: next < all.length, endCursor: page.length === 0 ? null : String(next) },
								nodes: page.map((i) => itemNode(i, project.fields))
							}
						}
					}
				});
			}
			case 'IssueConversation': {
				const id = ((body.variables ?? {}) as { id?: string }).id;
				const searched = this.searches.flatMap((s) => s.items).find((i) => i.id === id);
				const issue = searched !== undefined ? { ...searched, type: 'Issue' as const } : [...this.items.values()].flat().map((i) => i.content).find((c) => c?.type === 'Issue' && c.id === id);
				if (issue === undefined || issue === null || issue.type !== 'Issue') return send(res, 200, { data: { node: null } });
				const thread = issue.thread ?? [];
				return send(res, 200, {
					data: {
						node: {
							url: `https://github.com/${issue.repository}/issues/${issue.number}`,
							createdAt: '2026-11-20T09:00:00Z',
							bodyHTML: issue.bodyHtml ?? '',
							body: 'body' in issue ? (issue.body ?? '') : '',
							author: { login: 'octo-nexus' },
							comments: {
								totalCount: thread.length,
								nodes: thread.map((c, i) => ({
									url: `https://github.com/${issue.repository}/issues/${issue.number}#issuecomment-${i + 1}`,
									createdAt: c.createdAt,
									bodyHTML: c.bodyHtml,
									body: c.body ?? '',
									isMinimized: c.minimized !== undefined,
									minimizedReason: c.minimized ?? null,
									author: { login: c.author }
								}))
							},
							// Only PRs from the searches carry reviews.
							...(searched?.type === 'PullRequest'
								? {
										reviewThreads: {
											nodes: (searched.reviews ?? []).flatMap((r, i) =>
												(r.comments ?? []).map((c, j) => ({
													isResolved: c.thread === 'resolved',
													isOutdated: c.thread === 'outdated',
													comments: { nodes: [{ url: `https://github.com/${searched.repository}/pull/${searched.number}#discussion_r${i * 100 + j + 1}` }] }
												}))
											)
										},
										reviews: {
											totalCount: searched.reviews?.length ?? 0,
											nodes: (searched.reviews ?? []).map((r, i) => ({
												url: `https://github.com/${searched.repository}/pull/${searched.number}#pullrequestreview-${i + 1}`,
												createdAt: r.createdAt,
												bodyHTML: r.bodyHtml,
												body: r.body ?? '',
												state: r.state,
												author: { login: r.author },
												comments: {
													nodes: (r.comments ?? []).map((c, j) => ({
														url: `https://github.com/${searched.repository}/pull/${searched.number}#discussion_r${i * 100 + j + 1}`,
														createdAt: r.createdAt,
														bodyHTML: c.bodyHtml,
														body: c.body ?? '',
														path: c.path,
														author: { login: r.author }
													}))
												}
											}))
										}
									}
								: {})
						}
					}
				});
			}
			case 'InboxSearch': {
				const { query, first } = (body.variables ?? {}) as { query?: string; first?: number };
				const only = [...(query ?? '').matchAll(/\b(?:user|repo):(\S+)/g)].map((m) => m[1]!.toLowerCase());
				const found = (this.searches.find((s) => (query ?? '').includes(s.match))?.items ?? []).filter(({ repository: r }) => only.length === 0 || only.includes(r.toLowerCase()) || only.includes(r.split('/')[0]!.toLowerCase()));
				const page = found.slice(0, first ?? 30);
				return send(res, 200, { data: { search: { issueCount: found.length, nodes: page.map(searchNode) } } });
			}
			case 'RepositoryReleases': {
				const { owner, name } = (body.variables ?? {}) as { owner?: string; name?: string };
				const repo = `${owner}/${name}`;
				const list = this.releases.get(repo) ?? [];
				return send(res, 200, {
					data: {
						repository: {
							releases: {
								nodes: list.map((r) => ({ tagName: r.tagName, name: r.name, url: `https://github.com/${repo}/releases/tag/${r.tagName}`, publishedAt: r.publishedAt, author: { login: r.author ?? 'deploybot' } }))
							}
						}
					}
				});
			}
			case 'AddComment': {
				const { id, body: text } = (body.variables ?? {}) as { id?: string; body?: string };
				this.comments.push({ subjectId: id ?? '', body: text ?? '' });
				return send(res, 200, { data: { addComment: { clientMutationId: null } } });
			}
			case 'CloseIssue':
			case 'ClosePullRequest': {
				const { id } = (body.variables ?? {}) as { id?: string };
				this.closed.push(id ?? '');
				return send(res, 200, { data: { [operation === 'CloseIssue' ? 'closeIssue' : 'closePullRequest']: { clientMutationId: null } } });
			}
			case 'RecentPullRequests':
				return send(res, 200, {
					data: {
						search: {
							nodes: this.myPullRequests.map((pr) => ({
								id: pr.id,
								number: pr.number,
								title: pr.title,
								url: `https://github.com/${pr.repository}/pull/${pr.number}`,
								state: pr.state,
								isDraft: pr.isDraft ?? false,
								reviewDecision: pr.reviewDecision ?? null,
								updatedAt: pr.updatedAt,
								repository: { nameWithOwner: pr.repository },
								closingIssuesReferences: { totalCount: [...pr.body.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+[\w.-]+\/[\w.-]+#\d+/gi)].length }
							}))
						}
					}
				});
			case 'PullRequestBody': {
				const id = ((body.variables ?? {}) as { id?: string }).id;
				const pr = this.myPullRequests.find((p) => p.id === id);
				return send(res, 200, { data: { node: pr === undefined ? null : { id: pr.id, body: pr.body } } });
			}
			case 'UpdatePullRequestBody': {
				const { id, body: text } = (body.variables ?? {}) as { id?: string; body?: string };
				const pr = this.myPullRequests.find((p) => p.id === id);
				if (pr === undefined || typeof text !== 'string') return send(res, 200, { data: { updatePullRequest: null }, errors: [{ type: 'NOT_FOUND', message: 'no such pull request' }] });
				pr.body = text;
				// Like GitHub: "Closes owner/repo#n" links the PR to that issue (Development).
				for (const match of text.matchAll(/closes\s+([\w.-]+\/[\w.-]+)#(\d+)/gi)) {
					for (const [projectId, list] of this.items) {
						this.items.set(
							projectId,
							list.map((item) => {
								const c = item.content;
								if (c?.type !== 'Issue' || c.repository !== match[1] || c.number !== Number(match[2])) return item;
								const current = c.pullRequests ?? [];
								return current.some((p) => p.id === pr.id) ? item : { ...item, content: { ...c, pullRequests: [...current, pr] } };
							})
						);
					}
				}
				return send(res, 200, { data: { updatePullRequest: { pullRequest: { id: pr.id } } } });
			}
			case 'ItemDetails': {
				const ids = ((body.variables ?? {}) as { ids?: string[] }).ids ?? [];
				const all = [...this.items.values()].flat();
				return send(res, 200, { data: { nodes: ids.map((id) => { const item = all.find((i) => i.id === id); return item === undefined ? null : itemNode(item, this.projects.flatMap((p) => p.fields)); }) } });
			}
			case 'SetItemNumber':
			case 'SetItemSingleSelect':
			case 'ClearItemField': {
				const { project, item, field, value, option } = (body.variables ?? {}) as {
					project?: string;
					item?: string;
					field?: string;
					value?: number;
					option?: string;
				};
				const payload = operation === 'ClearItemField' ? 'clearProjectV2ItemFieldValue' : 'updateProjectV2ItemFieldValue';
				const target = (this.items.get(project ?? '') ?? []).find((i) => i.id === item);
				const newValue = operation === 'SetItemNumber' ? value : operation === 'SetItemSingleSelect' ? option : null;
				if (target === undefined || typeof field !== 'string' || newValue === undefined) {
					return send(res, 200, {
						data: { [payload]: null },
						errors: [{ type: 'NOT_FOUND', message: `Could not resolve to a node with the global id of '${item}'` }]
					});
				}
				this.updateItem(target.id, (i) => {
					const values = { ...i.values };
					if (newValue === null) delete values[field];
					else values[field] = newValue;
					return { ...i, values };
				});
				return send(res, 200, { data: { [payload]: { projectV2Item: { id: target.id } } } });
			}
			case 'UserId': {
				const login = (body.variables as { login?: string } | null)?.login ?? '';
				return send(res, 200, { data: { user: login === 'ghost' ? null : { id: `U_${login}` } } });
			}
			case 'AddAssignees':
			case 'RemoveAssignees': {
				const { id, ids } = (body.variables ?? {}) as { id?: string; ids?: string[] };
				const logins = (ids ?? []).map((u) => u.replace(/^U_/, ''));
				let found = false;
				for (const [projectId, list] of this.items) {
					this.items.set(
						projectId,
						list.map((item) => {
							if (item.content?.type !== 'Issue' || item.content.id !== id) return item;
							found = true;
							const current = item.content.assignees ?? [];
							const assignees = operation === 'AddAssignees' ? [...new Set([...current, ...logins])] : current.filter((l) => !logins.includes(l));
							return { ...item, content: { ...item.content, assignees } };
						})
					);
				}
				const payload = operation === 'AddAssignees' ? 'addAssigneesToAssignable' : 'removeAssigneesFromAssignable';
				return found
					? send(res, 200, { data: { [payload]: { clientMutationId: null } } })
					: send(res, 200, { data: { [payload]: null }, errors: [{ type: 'NOT_FOUND', message: `Could not resolve to a node with the global id of '${id}'` }] });
			}
			case 'ProjectFields': {
				const id = (body.variables as { id?: unknown } | null)?.id;
				const project = this.projects.find((p) => p.id === id);
				return send(res, 200, { data: { node: project === undefined ? null : projectNode(project, true) } });
			}
			default:
				return send(res, 200, { errors: [{ message: `FakeGitHub does not support operation ${operation}` }] });
		}
	}
}

function projectNode(project: FakeProject, withFields: boolean): unknown {
	return {
		id: project.id,
		number: project.number,
		title: project.title,
		closed: project.closed ?? false,
		owner: { __typename: project.owner.type, login: project.owner.login },
		...(withFields ? { fields: { nodes: project.fields } } : {})
	};
}

function itemNode(item: FakeProjectItem, fields: readonly FakeProjectField[]): unknown {
	const { content } = item;
	return {
		id: item.id,
		content:
			content === null
				? null
				: content.type === 'Issue'
					? {
							__typename: 'Issue',
							id: content.id,
							number: content.number,
							title: content.title,
							state: content.state ?? 'OPEN',
							lastEditedAt: content.edited?.at ?? null,
							editor: content.edited === undefined ? null : { login: content.edited.by },
							repository: { nameWithOwner: content.repository },
							assignees: { nodes: (content.assignees ?? []).map((login) => ({ login })) },
							labels: { nodes: content.labels ?? [] },
							comments: { totalCount: content.comments ?? 0 },
							closedByPullRequestsReferences: {
								nodes: (content.pullRequests ?? []).map((pr) => ({
									id: pr.id,
									number: pr.number,
									title: pr.title,
									url: `https://github.com/${pr.repository}/pull/${pr.number}`,
									state: pr.state,
									isDraft: pr.isDraft ?? false,
									reviewDecision: pr.reviewDecision ?? null,
									updatedAt: pr.updatedAt,
									repository: { nameWithOwner: pr.repository },
									headRefName: pr.branch ?? null,
									commits: { nodes: pr.checks === undefined ? [] : [{ commit: { statusCheckRollup: rollup(pr.checks) } }] }
								}))
							}
						}
					: { __typename: content.type },
		fieldValues: {
			// Each value with its field's type: option (by id), number, text, date or iteration (by title).
			nodes: Object.entries(item.values ?? {}).map(([fieldId, value]) => {
				const def = fields.find((f) => f.id === fieldId);
				const ref = { id: fieldId, name: def?.name ?? fieldId, dataType: def?.dataType ?? (typeof value === 'number' ? 'NUMBER' : 'SINGLE_SELECT') };
				if (typeof value === 'number') return { __typename: 'ProjectV2ItemFieldNumberValue', number: value, field: ref };
				if (def?.dataType === 'TEXT') return { __typename: 'ProjectV2ItemFieldTextValue', text: value, field: ref };
				if (def?.dataType === 'DATE') return { __typename: 'ProjectV2ItemFieldDateValue', date: value, field: ref };
				if (def?.dataType === 'ITERATION') return { __typename: 'ProjectV2ItemFieldIterationValue', title: value, field: ref };
				const option = def?.dataType === 'SINGLE_SELECT' ? def.options.find((o) => o.id === value) : undefined;
				return { __typename: 'ProjectV2ItemFieldSingleSelectValue', optionId: value, name: option?.name ?? value, field: ref };
			})
		}
	};
}

/** `statusCheckRollup` with `passed` CheckRuns succeeded and the rest failed (or in progress when pending). */
function rollup(checks: NonNullable<FakePullRequest['checks']>): unknown {
	const failing = checks.total - checks.passed;
	const counts = [{ state: 'SUCCESS', count: checks.passed }];
	if (failing > 0) counts.push({ state: checks.state === 'PENDING' ? 'IN_PROGRESS' : 'FAILURE', count: failing });
	return {
		state: checks.state,
		contexts: { checkRunCount: checks.total, checkRunCountsByState: counts, statusContextCount: 0, statusContextCountsByState: [] }
	};
}

function searchNode(i: FakeSearchItem): unknown {
	const common = {
		__typename: i.type,
		id: i.id,
		number: i.number,
		title: i.title,
		url: `https://github.com/${i.repository}/${i.type === 'Issue' ? 'issues' : 'pull'}/${i.number}`,
		state: i.state ?? 'OPEN',
		createdAt: i.createdAt ?? i.updatedAt,
		updatedAt: i.updatedAt,
		author: { login: i.author ?? 'octo-nexus' },
		repository: { nameWithOwner: i.repository },
		labels: { nodes: i.labels ?? [] },
		assignees: { nodes: (i.assignees ?? []).map((login) => ({ login })) },
		comments: { nodes: i.lastComment === undefined ? [] : [{ createdAt: i.lastComment.createdAt, author: { login: i.lastComment.author } }] }
	};
	if (i.type === 'Issue') return { ...common, timelineItems: { nodes: i.assignedBy === undefined ? [] : [{ createdAt: i.assignedAt ?? i.createdAt ?? i.updatedAt, actor: { login: i.assignedBy } }] } };
	return {
		...common,
		isDraft: i.isDraft ?? false,
		reviewDecision: i.reviewDecision ?? null,
		mergeable: i.mergeable ?? 'MERGEABLE',
		baseRefName: i.baseRefName ?? 'main',
		latestOpinionatedReviews: {
			nodes: [...new Map((i.reviews ?? []).filter((r) => r.state !== 'COMMENTED').map((r) => [r.author, r])).values()].map((r) => ({ state: r.state, author: { login: r.author } }))
		},
		reviewRequests: {
			nodes: (i.reviewRequests ?? []).map((r) => ({ requestedReviewer: 'login' in r ? { __typename: 'User', login: r.login } : { __typename: 'Team', combinedSlug: r.team } }))
		},
		reviewThreads: { nodes: (i.unresolvedThreadsLastBy ?? []).map((login) => ({ isResolved: false, comments: { nodes: [{ author: { login } }] } })) },
		closingIssuesReferences: {
			nodes: (i.linkedIssues ?? []).map((l) => ({ number: l.number, title: l.title, url: `https://github.com/${l.repository}/issues/${l.number}`, repository: { nameWithOwner: l.repository } }))
		},
		commits: {
			nodes: [
				{
					commit: {
						statusCheckRollup:
							i.checks === undefined
								? null
								: { state: i.checks.state, contexts: { nodes: i.checks.runs.map((r) => ({ __typename: 'CheckRun', name: r.name, status: r.conclusion === null ? 'IN_PROGRESS' : 'COMPLETED', conclusion: r.conclusion })) } }
					}
				}
			]
		}
	};
}

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
	res.writeHead(status, { 'content-type': 'application/json', ...headers });
	res.end(JSON.stringify(body));
}

function safeJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}
