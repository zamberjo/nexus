import type { PullRequestState } from '#core/domain/task/linked-pull-request';
import { t } from './i18n';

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
	draft: t('labels.prState.draft'),
	open: t('labels.prState.open'),
	in_review: t('labels.prState.inReview'),
	merged: t('labels.prState.merged'),
	closed: t('labels.prState.closed')
};

/** Variable CSS del color de un estado de PR. */
export const PR_STATE_TONE: Record<PullRequestState, string> = {
	draft: 'var(--nx-pr-draft)',
	open: 'var(--nx-pr-open)',
	in_review: 'var(--nx-pr-review)',
	merged: 'var(--nx-pr-merged)',
	closed: 'var(--nx-pr-closed)'
};
