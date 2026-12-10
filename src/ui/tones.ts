import type { PullRequestState } from '#core/domain/task/linked-pull-request';

/**
 * Variable CSS del color de una columna, por su nombre (GitHub no da el
 * color): el punto y el tinte del chip. Sin columna (tarea local), la de Backlog.
 */
export function columnTone(name: string | null): string {
	const n = (name ?? '').toLowerCase();
	if (n === '' || /backlog|icebox|someday|algún día/.test(n)) return 'var(--nx-col-back)';
	if (/done|hecho|cerrad|terminad|closed|complet/.test(n)) return 'var(--nx-col-done)';
	if (/review|revisi|validat|valida/.test(n)) return 'var(--nx-col-rev)';
	if (/progress|curso|doing|haciendo/.test(n)) return 'var(--nx-col-prog)';
	if (/block|bloque/.test(n)) return 'var(--nx-err)';
	return 'var(--nx-col-todo)';
}

export const PR_STATE_LABEL: Record<PullRequestState, string> = {
	draft: 'borrador',
	open: 'abierta',
	in_review: 'en revisión',
	merged: 'fusionada',
	closed: 'cerrada'
};

/** Variable CSS del color de un estado de PR. */
export const PR_STATE_TONE: Record<PullRequestState, string> = {
	draft: 'var(--nx-pr-draft)',
	open: 'var(--nx-pr-open)',
	in_review: 'var(--nx-pr-review)',
	merged: 'var(--nx-pr-merged)',
	closed: 'var(--nx-pr-closed)'
};
