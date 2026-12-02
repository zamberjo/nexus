import type { Task } from '#core/domain/task/task';

/** Qué hace Enter en «Añadir al plan…»: planificar una tarea que ya existe o crear una local. */
export type PlanAddOption = { readonly kind: 'task'; readonly task: Task } | { readonly kind: 'create'; readonly title: string };

export interface PlanAddChoice {
	readonly options: readonly PlanAddOption[];
	/** Opción que elige Enter si no se ha movido la selección; `-1` si no hay ninguna. */
	readonly selected: number;
	/** Por qué no hay nada que elegir (p. ej. una issue que no está importada). */
	readonly message: string | null;
}

const MAX_SUGGESTIONS = 6;

/** `#773` u `owner/repo#773`: se busca la issue, nunca se crea una tarea con ese título. */
export const isIssueRef = (text: string) => /^(?:[\w.-]+\/[\w.-]+)?#\d+$/.test(text.trim());

/**
 * Opciones de «Añadir al plan…» para lo escrito, a partir de las tareas
 * abiertas que encuentra la búsqueda (`found`). Las que ya están en el plan
 * no se ofrecen. Enter elige por defecto la tarea de esa issue o la de título
 * idéntico; si no hay ninguna, crear una tarea local con ese título. Las
 * coincidencias parciales se ofrecen, pero hay que elegirlas.
 */
export function planAddChoice(text: string, found: readonly Task[], plannedIds: ReadonlySet<string>): PlanAddChoice {
	const title = text.trim();
	if (title === '') return { options: [], selected: -1, message: null };
	const open = found.filter((t) => !t.isCompleted);
	const candidates = open.filter((t) => !plannedIds.has(t.id.value)).slice(0, MAX_SUGGESTIONS);
	const tasks: PlanAddOption[] = candidates.map((task) => ({ kind: 'task', task }));

	if (isIssueRef(title)) {
		if (tasks.length > 0) return { options: tasks, selected: 0, message: null };
		const message = open.length > 0 ? `${title} ya está en el plan` : `No hay ninguna tarea abierta con la issue ${title}. Sincroniza el Project o comprueba el número.`;
		return { options: [], selected: -1, message };
	}

	const options: PlanAddOption[] = [...tasks, { kind: 'create', title }];
	const exact = candidates.findIndex((t) => t.title.value.toLowerCase() === title.toLowerCase());
	return { options, selected: exact === -1 ? options.length - 1 : exact, message: null };
}
