import { combineAll, err, ok, type AsyncResult, type Result } from '#core/shared/result';
import { GitHubApiError } from '#core/shared/errors';
import type {
	GitHubError,
	GitHubPort,
	GitHubProjectFields,
	GitHubProjectListing,
	GitHubProjectSummary,
	GitHubSelectOption,
	GitHubViewer
} from '#core/application/ports/github';
import type { GraphQLTransport } from './graphql-transport';

const VIEWER_QUERY = `query Viewer {
  viewer { login name }
}`;

const PROJECT_SUMMARY = `fragment ProjectSummary on ProjectV2 {
  id number title closed
  owner { __typename ... on Organization { login } ... on User { login } }
}`;

/** Hasta 100 Projects propios y 100 por organización: sin paginar todavía. */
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

const PROJECT_FIELDS_QUERY = `query ProjectFields($id: ID!) {
  node(id: $id) {
    ... on ProjectV2 {
      ...ProjectSummary
      fields(first: 100) {
        nodes {
          ... on ProjectV2FieldCommon { id name dataType }
          ... on ProjectV2SingleSelectField { options { id name } }
        }
      }
    }
  }
}
${PROJECT_SUMMARY}`;

/** `GitHubPort` sobre la API GraphQL v4. Valida la forma de cada respuesta. */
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

	/**
	 * Tolera respuestas parciales: si el token no puede leer los Projects de
	 * un dueño, GitHub devuelve `projectsV2: null` ahí y un error con ese
	 * `path`. Ese dueño se anota como inaccesible y se sigue con el resto.
	 * Un error en cualquier otro sitio sigue siendo `GitHubApiError`.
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
	 * GitHub responde a un dueño o número que no existe con un error
	 * `NOT_FOUND`; eso es `null`. Cualquier otro error (p. ej. FORBIDDEN por
	 * falta de permisos) es `GitHubApiError` con su mensaje.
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

	async projectFields(projectNodeId: string): AsyncResult<GitHubProjectFields | null, GitHubError> {
		const body = await this.transport.request(PROJECT_FIELDS_QUERY, { id: projectNodeId });
		return body.andThen(dataOf).andThen((data) => {
			const node = field(data, 'node');
			// Un id que no es de un ProjectV2 devuelve `{}`: los fragmentos no aplican.
			if (node === null || node === undefined || field(node, 'id') === undefined) return ok(null);
			return toSummary(node).andThen((project) => {
				const singleSelectFields: { id: string; name: string; options: GitHubSelectOption[] }[] = [];
				const numberFields: { id: string; name: string }[] = [];
				for (const f of nodes(field(node, 'fields'))) {
					const id = field(f, 'id');
					const name = field(f, 'name');
					const dataType = field(f, 'dataType');
					if (typeof id !== 'string' || typeof name !== 'string') continue;
					if (dataType === 'NUMBER') numberFields.push({ id, name });
					if (dataType === 'SINGLE_SELECT') {
						const options = toOptions(field(f, 'options'));
						if (options.isErr()) return err(options.error);
						singleSelectFields.push({ id, name, options: options.value });
					}
				}
				return ok({ project, singleSelectFields, numberFields });
			});
		});
	}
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

/** Extrae `data` de una respuesta GraphQL o convierte su lista `errors` en `GitHubApiError`. */
function dataOf(body: unknown): Result<unknown, GitHubError> {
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
 * Dueño cuyos Projects señala el `path` de un error de `ViewerProjects`:
 * `viewer.projectsV2…` es el propio usuario y
 * `viewer.organizations.nodes[i].projectsV2…`, la organización i. `null` si el
 * error está en otro sitio.
 */
function projectsOwnerAt(path: unknown, viewer: unknown): string | null {
	if (!Array.isArray(path) || path[0] !== 'viewer') return null;
	if (path[1] === 'projectsV2') {
		const login = field(viewer, 'login');
		return typeof login === 'string' ? login : null;
	}
	if (path[1] === 'organizations' && path[2] === 'nodes' && typeof path[3] === 'number' && path[4] === 'projectsV2') {
		// Índice sobre la lista cruda: `nodes()` quita los null y desplazaría las posiciones.
		const orgs = field(field(viewer, 'organizations'), 'nodes');
		const org = Array.isArray(orgs) ? orgs[path[3]] : undefined;
		const orgLogin = field(org, 'login');
		return typeof orgLogin === 'string' ? orgLogin : null;
	}
	return null;
}

/** `nodes` de una conexión GraphQL, o `[]` si no tiene esa forma. */
function nodes(connection: unknown): unknown[] {
	const list = field(connection, 'nodes');
	return Array.isArray(list) ? list.filter((n) => n !== null) : [];
}

function field(value: unknown, key: string): unknown {
	return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}
