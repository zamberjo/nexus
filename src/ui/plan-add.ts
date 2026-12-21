import type { Task } from '#core/domain/task/task';
import { t } from './i18n';

/** What Enter does in «Añadir al plan…»: plan an existing task or create a local one. */
export type PlanAddOption = { readonly kind: 'task'; readonly task: Task } | { readonly kind: 'create'; readonly title: string };

export interface PlanAddChoice {
	readonly options: readonly PlanAddOption[];
	/** Option Enter picks if the selection hasn't moved; `-1` if there is none. */
	readonly selected: number;
	/** Why there is nothing to pick (e.g. an issue that is not imported). */
	readonly message: string | null;
}

const MAX_SUGGESTIONS = 6;

/** `#773` or `owner/repo#773`: looks up the issue, never creates a task with that title. */
export const isIssueRef = (text: string) => /^(?:[\w.-]+\/[\w.-]+)?#\d+$/.test(text.trim());

/**
 * «Añadir al plan…» options for the typed text, from the open tasks the
 * search finds (`found`). Tasks already in the plan are not offered. Enter
 * picks that issue's task or the one with an identical title by default; if
 * there is none, it creates a local task with that title. Partial matches are
 * offered but have to be picked explicitly.
 */
export function planAddChoice(text: string, found: readonly Task[], plannedIds: ReadonlySet<string>): PlanAddChoice {
	const title = text.trim();
	if (title === '') return { options: [], selected: -1, message: null };
	const open = found.filter((t) => !t.isCompleted);
	const candidates = open.filter((t) => !plannedIds.has(t.id.value)).slice(0, MAX_SUGGESTIONS);
	const tasks: PlanAddOption[] = candidates.map((task) => ({ kind: 'task', task }));

	if (isIssueRef(title)) {
		if (tasks.length > 0) return { options: tasks, selected: 0, message: null };
		const message = open.length > 0 ? t('today.planAdd.alreadyPlanned', { ref: title }) : t('today.planAdd.notImported', { ref: title });
		return { options: [], selected: -1, message };
	}

	const options: PlanAddOption[] = [...tasks, { kind: 'create', title }];
	const exact = candidates.findIndex((t) => t.title.value.toLowerCase() === title.toLowerCase());
	return { options, selected: exact === -1 ? options.length - 1 : exact, message: null };
}
