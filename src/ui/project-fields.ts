import type { Task } from '#core/domain/task/task';
import { t } from './i18n';

/**
 * Campos del Project que la tarjeta del Kanban enseña en chips (rediseño
 * 1.1): el Sprint (o iteración) abreviado y el Domain (o área) tal cual.
 * Salen de `task.details.fields`, que trae la descarga con el nombre de
 * GitHub de cada campo.
 */
export interface FieldChips {
	readonly sprint: string | null;
	readonly domain: string | null;
}

const SPRINT = /^(sprint|iteraci|iteration|ciclo|cycle)/i;
const DOMAIN = /^(domain|dominio|área|area|component|componente|team|equipo)/i;

/** «Sprint 24» → «S24»; sin número, el valor tal cual. */
export function shortSprint(value: string): string {
	const numbers = value.match(/\d+/g);
	return numbers === null ? value : t('kanban.chips.sprintShort', { number: numbers[numbers.length - 1]! });
}

export function fieldChips(task: Task): FieldChips {
	const sprint = task.details.fields.find((f) => SPRINT.test(f.name.trim()));
	const domain = task.details.fields.find((f) => DOMAIN.test(f.name.trim()));
	return { sprint: sprint === undefined ? null : shortSprint(sprint.value), domain: domain?.value ?? null };
}
