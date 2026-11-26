import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * GitHub falso para Vitest y los e2e: un servidor HTTP local que habla como la
 * API GraphQL v4 en lo que Nexus usa. No ejecuta GraphQL de verdad: reconoce la
 * operación por su nombre (`query Viewer { … }`) y responde con el estado que
 * el test haya preparado. Importa solo de `node:*` para poder usarse desde
 * cualquiera de los dos runners.
 */
export interface FakeViewer {
	readonly login: string;
	readonly name: string | null;
}

export type FakeProjectField =
	| { readonly id: string; readonly name: string; readonly dataType: 'SINGLE_SELECT'; readonly options: readonly { id: string; name: string }[] }
	| { readonly id: string; readonly name: string; readonly dataType: 'NUMBER' | 'TEXT' | 'DATE' | 'ITERATION' };

/** Project v2. Los de dueño `User` aparecen como propios del viewer; los de `Organization`, bajo su organización. */
export interface FakeProject {
	readonly id: string;
	readonly number: number;
	readonly title: string;
	readonly owner: { readonly login: string; readonly type: 'User' | 'Organization' };
	readonly closed?: boolean;
	readonly fields: readonly FakeProjectField[];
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
	/** Si no es null, toda petición responde 403 de rate limit hasta esa fecha (epoch s). */
	rateLimitResetEpochSeconds: number | null = null;

	private constructor(private readonly server: Server) {}

	static async start(): Promise<FakeGitHub> {
		let fake: FakeGitHub | null = null;
		const server = createServer((req, res) => void fake!.handle(req, res));
		fake = new FakeGitHub(server);
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		return fake;
	}

	get url(): string {
		return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/graphql`;
	}

	/** Da por válido `token`, cuyo dueño es `viewer`. */
	acceptToken(token: string, viewer: FakeViewer): void {
		this.tokens.set(token, viewer);
	}

	addProject(project: FakeProject): void {
		this.projects.push(project);
	}

	/**
	 * El token no puede leer los Projects de `login` (organización o el propio
	 * usuario). GitHub responde entonces con datos parciales: `projectsV2: null`
	 * en ese dueño y un error FORBIDDEN con su `path`, como hace con un PAT de
	 * grano fino sin permiso de Projects.
	 */
	forbidProjectsOf(login: string): void {
		this.forbiddenOwners.add(login);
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
		const orgs = [...new Set(this.projects.filter((p) => p.owner.type === 'Organization').map((p) => p.owner.login))];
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

	stop(): Promise<void> {
		return new Promise((resolve) => this.server.close(() => resolve()));
	}

	private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
		const chunks: Buffer[] = [];
		for await (const chunk of req) chunks.push(chunk as Buffer);
		const body = safeJson(Buffer.concat(chunks).toString('utf8')) as { query?: unknown; variables?: unknown } | null;
		const token = /^bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1] ?? null;
		const operation = typeof body?.query === 'string' ? (/^\s*(?:query|mutation)\s+(\w+)/.exec(body.query)?.[1] ?? null) : null;
		this.requests.push({ token, operation, variables: body?.variables ?? null });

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
			case 'ViewerProjects':
				return send(res, 200, this.viewerProjects(viewer));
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
