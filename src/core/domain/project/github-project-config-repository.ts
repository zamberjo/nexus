import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { GitHubProjectConfig } from './github-project-config';
import type { ProjectConfigId } from './project-config-id';

export interface GitHubProjectConfigRepository {
	create(config: GitHubProjectConfig): AsyncResult<void, StorageError>;
	/** Guarda el filtro de importación y la última descarga (el mapeo y las columnas no cambian). */
	update(config: GitHubProjectConfig): AsyncResult<void, StorageError | NotFoundError>;
	/** Borra la configuración y sus columnas. Recibe la instancia de `remove()` para guardar su evento. */
	delete(config: GitHubProjectConfig): AsyncResult<void, StorageError | NotFoundError>;
	findById(id: ProjectConfigId): AsyncResult<GitHubProjectConfig | null, StorageError>;
	findByProjectNodeId(nodeId: string): AsyncResult<GitHubProjectConfig | null, StorageError>;
	/** Por orden de alta. */
	findAll(): AsyncResult<readonly GitHubProjectConfig[], StorageError>;
}
