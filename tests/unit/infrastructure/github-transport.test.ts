import { describe, expect, it } from 'vitest';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { TauriGraphQLTransport } from '#infrastructure/github/tauri-graphql-transport';
import type { Invoke } from '#infrastructure/persistence/sqlite/tauri-sql-database';
import { unwrap, unwrapErr } from '../../support/fixtures';

const resolving = (value: unknown): Invoke => async <T>() => value as T;
const rejecting = (reason: unknown): Invoke => () => Promise.reject(reason);
const viewer = (invoke: Invoke) => new GraphQLGitHubAdapter(new TauriGraphQLTransport(invoke)).viewer();

describe('GitHub GraphQL adapter over Tauri', () => {
	it('reads the viewer from the response', async () => {
		expect(unwrap(await viewer(resolving({ data: { viewer: { login: 'octo', name: null } } })))).toEqual({ login: 'octo', name: null });
	});

	it('GraphQL errors and responses with another shape are GitHubApiError', async () => {
		expect(unwrapErr(await viewer(resolving({ errors: [{ message: 'Field x missing' }] })))).toMatchObject({
			kind: 'GitHubApiError',
			message: 'Field x missing'
		});
		expect(unwrapErr(await viewer(resolving({ data: { viewer: { name: 'sin login' } } }))).kind).toBe('GitHubApiError');
		expect(unwrapErr(await viewer(resolving({}))).kind).toBe('GitHubApiError');
	});

	it.each([
		[{ kind: 'notConnected' }, 'GitHubNotConnectedError'],
		[{ kind: 'auth', message: 'Bad credentials' }, 'GitHubAuthError'],
		[{ kind: 'rateLimit', message: 'slow down', resetsAtEpochMs: 42 }, 'GitHubRateLimitError'],
		[{ kind: 'network', message: 'dns' }, 'NetworkError'],
		[{ kind: 'storage', message: 'keychain locked' }, 'StorageError'],
		[{ kind: 'http', status: 502, message: '' }, 'GitHubApiError'],
		['IPC caído', 'NetworkError']
	])('the Rust error %j arrives as %s', async (reason, kind) => {
		expect(unwrapErr(await viewer(rejecting(reason))).kind).toBe(kind);
	});

	it('the rate limit keeps the reset time', async () => {
		expect(unwrapErr(await viewer(rejecting({ kind: 'rateLimit', message: '', resetsAtEpochMs: 42 })))).toMatchObject({ resetsAtEpochMs: 42 });
	});
});

describe('Project list with a partial response', () => {
	const projects = (invoke: Invoke) => new GraphQLGitHubAdapter(new TauriGraphQLTransport(invoke)).listProjects();
	const forbidden = (path: readonly (string | number)[]) => ({ type: 'FORBIDDEN', path, message: 'Resource not accessible by personal access token' });

	it('the path index counts the null organizations GitHub leaves in the list', async () => {
		const body = {
			data: { viewer: { login: 'octo', projectsV2: { nodes: [] }, organizations: { nodes: [null, { login: 'acme', projectsV2: null }] } } },
			errors: [forbidden(['viewer', 'organizations', 'nodes', 1, 'projectsV2'])]
		};
		expect(unwrap(await projects(resolving(body)))).toEqual({ projects: [], inaccessibleOwners: ['acme'] });
	});

	it('an error outside an owner\'s projectsV2 is still GitHubApiError', async () => {
		const body = {
			data: { viewer: { login: 'octo', projectsV2: { nodes: [] }, organizations: null } },
			errors: [forbidden(['viewer', 'organizations'])]
		};
		expect(unwrapErr(await projects(resolving(body)))).toMatchObject({ kind: 'GitHubApiError', message: 'Resource not accessible by personal access token' });
	});
});
