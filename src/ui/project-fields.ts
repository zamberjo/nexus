import type { Task } from '#core/domain/task/task';
import { t } from './i18n';

/**
 * Project fields the Kanban card shows as chips (redesign 1.1): the Sprint
 * (or iteration) abbreviated and the Domain (or area) as is. They come from
 * `task.details.fields`, which the download fills with each field's GitHub
 * name.
 */
export interface FieldChips {
	readonly sprint: string | null;
	readonly domain: string | null;
}

const SPRINT = /^(sprint|iteraci|iteration|ciclo|cycle)/i;
const DOMAIN = /^(domain|dominio|área|area|component|componente|team|equipo)/i;

/** «Sprint 24» → «S24»; without a number, the value as is. */
export function shortSprint(value: string): string {
	const numbers = value.match(/\d+/g);
	return numbers === null ? value : t('kanban.chips.sprintShort', { number: numbers[numbers.length - 1]! });
}

export function fieldChips(task: Task): FieldChips {
	const sprint = task.details.fields.find((f) => SPRINT.test(f.name.trim()));
	const domain = task.details.fields.find((f) => DOMAIN.test(f.name.trim()));
	return { sprint: sprint === undefined ? null : shortSprint(sprint.value), domain: domain?.value ?? null };
}
