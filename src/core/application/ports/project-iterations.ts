import type { AsyncResult } from '../../shared/result';
import type { StorageError } from '../../shared/errors';

/** A sprint or cycle: an iteration of a GitHub Project's iteration field. */
export interface ProjectIteration {
	/** Name of the field («Sprint», «Iteration»…). Tasks carry the iteration's title under it. */
	readonly fieldName: string;
	readonly title: string;
	/** First day, `YYYY-MM-DD`. */
	readonly startDate: string;
	readonly days: number;
}

/** Iterations of each followed Project, as of its last pull. */
export interface ProjectIterationsStore {
	/** By project configuration id. */
	all(): AsyncResult<ReadonlyMap<string, readonly ProjectIteration[]>, StorageError>;
	/** Writes only if they changed. */
	replace(configId: string, iterations: readonly ProjectIteration[]): AsyncResult<void, StorageError>;
}
