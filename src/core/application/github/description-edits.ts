import { err, type AsyncResult } from '../../shared/result';
import type { StorageError, ValidationError } from '../../shared/errors';
import { TaskId } from '../../domain/task/task-id';
import type { DescriptionEdit, DescriptionEditsStore } from '../ports/description-edits';

/**
 * What to store for a description GitHub reports, or `null` if nothing
 * changed. The first time an issue is seen there is nothing to compare with,
 * and the user's own edits need no telling.
 */
export function nextDescriptionEdit(
	known: DescriptionEdit | undefined,
	remote: { readonly taskId: string; readonly editedAtEpochMs: number | null; readonly editor: string | null },
	viewerLogin: string
): DescriptionEdit | null {
	if (known === undefined) return { ...remote, unread: false };
	if (remote.editedAtEpochMs === null || remote.editedAtEpochMs <= (known.editedAtEpochMs ?? 0)) return null;
	return { ...remote, unread: remote.editor?.toLowerCase() !== viewerLogin.toLowerCase() };
}

export class ListDescriptionChanges {
	constructor(private readonly edits: DescriptionEditsStore) {}

	execute(): AsyncResult<readonly DescriptionEdit[], StorageError> {
		return this.edits.unread();
	}
}

export class MarkDescriptionSeen {
	constructor(private readonly edits: DescriptionEditsStore) {}

	async execute(taskId: string): AsyncResult<void, ValidationError | StorageError> {
		const id = TaskId.of(taskId);
		return id.isErr() ? err(id.error) : this.edits.markSeen(id.value);
	}
}
