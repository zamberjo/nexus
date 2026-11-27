import { err, ok, type AsyncResult } from '../../shared/result';
import { NotFoundError, ValidationError, type StorageError } from '../../shared/errors';
import type { IdGeneratorPort } from '../../shared/id-generator';
import { INBOX_LAYOUTS, type SavedView, type SavedViewsPort } from '../ports/saved-views';

const MAX_NAME = 60;

/** Vistas guardadas, en el orden en que se crearon. */
export class ListSavedViews {
	constructor(private readonly views: SavedViewsPort) {}

	execute(): AsyncResult<readonly SavedView[], StorageError> {
		return this.views.list();
	}
}

/**
 * Guarda la vista actual con un nombre. Si ya hay una con ese nombre (sin
 * distinguir mayúsculas), la sustituye: guardar dos veces "Bugs" actualiza
 * la misma vista.
 */
export class SaveView {
	constructor(
		private readonly views: SavedViewsPort,
		private readonly ids: IdGeneratorPort
	) {}

	async execute(input: { name: string; layout: string; query: string }): AsyncResult<SavedView, ValidationError | StorageError> {
		const name = input.name.trim();
		if (name === '') return err(new ValidationError('savedView.name', 'cannot be empty'));
		if (name.length > MAX_NAME) return err(new ValidationError('savedView.name', `cannot exceed ${MAX_NAME} characters`));
		const layout = INBOX_LAYOUTS.find((l) => l === input.layout);
		if (layout === undefined) return err(new ValidationError('savedView.layout', `must be one of ${INBOX_LAYOUTS.join(', ')}`));

		const current = await this.views.list();
		if (current.isErr()) return err(current.error);
		const existing = current.value.find((v) => v.name.toLowerCase() === name.toLowerCase());
		const view: SavedView = { id: existing?.id ?? this.ids.next(), name, layout, query: input.query };
		const next = existing === undefined ? [...current.value, view] : current.value.map((v) => (v.id === existing.id ? view : v));
		const saved = await this.views.saveAll(next);
		return saved.isErr() ? err(saved.error) : ok(view);
	}
}

export class DeleteSavedView {
	constructor(private readonly views: SavedViewsPort) {}

	async execute(id: string): AsyncResult<void, NotFoundError | StorageError> {
		const current = await this.views.list();
		if (current.isErr()) return err(current.error);
		if (!current.value.some((v) => v.id === id)) return err(new NotFoundError('SavedView', id));
		return this.views.saveAll(current.value.filter((v) => v.id !== id));
	}
}
