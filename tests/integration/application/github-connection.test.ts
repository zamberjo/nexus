import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConnectGitHub, DisconnectGitHub, GetGitHubConnection } from '#core/application/github/github-connection';
import { GraphQLGitHubAdapter } from '#infrastructure/github/graphql-github-adapter';
import { SqliteGitHubConnectionStore } from '#infrastructure/settings/sqlite-github-connection-store';
import { FakeGitHub } from '../../support/fake-github';
import { FetchGraphQLTransport, InMemoryKeychain } from '../../support/in-memory-keychain';
import { testApp } from '../../support/app';
import { unwrap, unwrapErr } from '../../support/fixtures';

let github: FakeGitHub;
let keychain: InMemoryKeychain;
let connect: ConnectGitHub;
let disconnect: DisconnectGitHub;
let connection: GetGitHubConnection;
let app: ReturnType<typeof testApp>;

beforeEach(async () => {
	github = await FakeGitHub.start();
	github.acceptToken('ghp_valid', { login: 'octo-nexus', name: 'Octo Nexus' });
	keychain = new InMemoryKeychain();
	app = testApp();
	const store = new SqliteGitHubConnectionStore(app.db, app.clock);
	const adapter = new GraphQLGitHubAdapter(new FetchGraphQLTransport(github.url, keychain));
	connect = new ConnectGitHub(keychain, adapter, store, app.clock);
	disconnect = new DisconnectGitHub(keychain, store);
	connection = new GetGitHubConnection(keychain, store);
});

afterEach(() => github.stop());

describe('Connecting the GitHub account', () => {
	it('a valid token is stored in the keychain and the account is remembered', async () => {
		const account = unwrap(await connect.execute('  ghp_valid \n'));
		expect(account.login).toBe('octo-nexus');
		expect(keychain.token).toBe('ghp_valid');
		expect(github.requests.at(-1)).toMatchObject({ token: 'ghp_valid', operation: 'Viewer' });

		const state = unwrap(await connection.execute());
		expect(state).toEqual({ status: 'connected', account: { login: 'octo-nexus', name: 'Octo Nexus', connectedAt: app.clock.now() } });
	});

	it('a token that GitHub rejects is not stored', async () => {
		const error = unwrapErr(await connect.execute('ghp_wrong'));
		expect(error.kind).toBe('GitHubAuthError');
		expect(keychain.token).toBeNull();
		expect(unwrap(await connection.execute())).toEqual({ status: 'disconnected' });
	});

	it('if GitHub rate-limits the requests, the error says when to retry', async () => {
		github.rateLimitResetEpochSeconds = 1_795_000_000;
		const error = unwrapErr(await connect.execute('ghp_valid'));
		expect(error).toMatchObject({ kind: 'GitHubRateLimitError', resetsAtEpochMs: 1_795_000_000_000 });
		expect(keychain.token).toBeNull();
	});

	it('if GitHub does not respond, it is a network error', async () => {
		await github.stop();
		expect(unwrapErr(await connect.execute('ghp_valid')).kind).toBe('NetworkError');
	});

	it.each(['', '   ', 'ghp_with space'])('rejects "%s" without calling GitHub', async (token) => {
		expect(unwrapErr(await connect.execute(token)).kind).toBe('ValidationError');
		expect(github.requests).toEqual([]);
	});
});

describe('Status and disconnecting', () => {
	it('without a token in the keychain there is no connection, even if an account is still remembered', async () => {
		unwrap(await connect.execute('ghp_valid'));
		keychain.token = null;
		expect(unwrap(await connection.execute())).toEqual({ status: 'disconnected' });
	});

	it('disconnecting deletes the token and the account, and doing it again does not fail', async () => {
		unwrap(await connect.execute('ghp_valid'));
		unwrap(await disconnect.execute());
		unwrap(await disconnect.execute());
		expect(keychain.token).toBeNull();
		expect(app.db.raw.prepare(`SELECT count(*) AS n FROM app_settings WHERE key = 'github.account'`).get()).toEqual({ n: 0 });
		expect(unwrap(await connection.execute())).toEqual({ status: 'disconnected' });
	});

	it('reconnecting with another account replaces the remembered one', async () => {
		github.acceptToken('ghp_other', { login: 'other', name: null });
		unwrap(await connect.execute('ghp_valid'));
		unwrap(await connect.execute('ghp_other'));
		const state = unwrap(await connection.execute());
		expect(state.status === 'connected' && state.account).toMatchObject({ login: 'other', name: null });
	});
});
