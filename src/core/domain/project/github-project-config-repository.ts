import type { AsyncResult } from '../../shared/result';
import type { NotFoundError, StorageError } from '../../shared/errors';
import type { GitHubProjectConfig } from './github-project-config';
import type { ProjectConfigId } from './project-config-id';

export interface GitHubProjectConfigRepository {
	create(config: GitHubProjectConfig): AsyncResult<void, StorageError>;
	/** Saves the import filter and the last pull (mapping and columns don't change). */
	update(config: GitHubProjectConfig): AsyncResult<void, StorageError | NotFoundError>;
	/** Deletes the config and its columns. Takes the instance from `remove()` to store its event. */
	delete(config: GitHubProjectConfig): AsyncResult<void, StorageError | NotFoundError>;
	findById(id: ProjectConfigId): AsyncResult<GitHubProjectConfig | null, StorageError>;
	findByProjectNodeId(nodeId: string): AsyncResult<GitHubProjectConfig | null, StorageError>;
	/** In order of creation. */
	findAll(): AsyncResult<readonly GitHubProjectConfig[], StorageError>;
}
