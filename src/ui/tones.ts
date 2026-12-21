import type { PullRequestState } from '#core/domain/task/linked-pull-request';
import { t } from './i18n';

/**
 * CSS variable for a column's colour, by its name (GitHub does not provide the
 * colour): the dot and the chip tint. Without a column (local task), Backlog's.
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

/** CSS variable for a PR state's colour. */
export const PR_STATE_TONE: Record<PullRequestState, string> = {
	draft: 'var(--nx-pr-draft)',
	open: 'var(--nx-pr-open)',
	in_review: 'var(--nx-pr-review)',
	merged: 'var(--nx-pr-merged)',
	closed: 'var(--nx-pr-closed)'
};
