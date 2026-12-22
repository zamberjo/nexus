import { err, ok, type AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';
import type { GitHubProjectConfigRepository } from '../../domain/project/github-project-config-repository';
import type { ProjectIteration, ProjectIterationsStore } from '../ports/project-iterations';

/** The sprints of the Projects being followed, oldest first; the same one in two Projects counts once. */
export class ListSprints {
	constructor(
		private readonly configs: GitHubProjectConfigRepository,
		private readonly iterations: ProjectIterationsStore
	) {}

	async execute(): AsyncResult<readonly ProjectIteration[], StorageError> {
		const [configs, stored] = await Promise.all([this.configs.findAll(), this.iterations.all()]);
		if (configs.isErr()) return err(configs.error);
		if (stored.isErr()) return err(stored.error);
		const sprints = new Map<string, ProjectIteration>();
		for (const config of configs.value) {
			for (const i of stored.value.get(config.id.value) ?? []) sprints.set(`${i.startDate} ${i.days} ${i.title}`, i);
		}
		return ok([...sprints.values()].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.title.localeCompare(b.title)));
	}
}
