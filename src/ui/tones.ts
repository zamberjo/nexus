import type { PullRequestState } from '#core/domain/task/linked-pull-request';

/** Variable CSS del punto de color de una columna, por su nombre (GitHub no da el color). */
export function columnTone(name: string | null): string {
	const n = (name ?? '').toLowerCase();
	if (/done|hecho|cerrad|terminad|closed|complet/.test(n)) return 'var(--nx-ok)';
	if (/review|revisi/.test(n)) return 'var(--nx-warn)';
	if (/progress|curso|doing|haciendo/.test(n)) return 'var(--nx-info)';
	if (/block|bloque/.test(n)) return 'var(--nx-err)';
	return 'var(--nx-text-3)';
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
