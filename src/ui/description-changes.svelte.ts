import type { DescriptionChange } from '#core/application/github/pull-github-project';
import type { DescriptionEdit } from '#core/application/ports/description-edits';
import { notifyDesktop } from '#infrastructure/desktop/notifications';
import { deepWork } from './deep-work.svelte';
import { nexus } from './nexus';
import { preferences } from './preferences.svelte';
import { focusedTaskId } from './timer.svelte';
import { t } from './i18n';

/** Descriptions others changed since the task was last opened, by task id. */
export const descriptionChanges = $state<{ byTask: Readonly<Record<string, DescriptionEdit>> }>({ byTask: {} });

const MAX_LISTED = 3;

export async function loadDescriptionChanges(): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const unread = await app.value.tasks.descriptionChanges.list.execute();
	if (unread.isOk()) descriptionChanges.byTask = Object.fromEntries(unread.value.map((e) => [e.taskId, e]));
}

export async function markDescriptionSeen(taskId: string): Promise<void> {
	const app = await nexus();
	if (app.isErr()) return;
	const seen = await app.value.tasks.descriptionChanges.markSeen.execute(taskId);
	if (seen.isOk()) await loadDescriptionChanges();
}

export const editorName = (editor: string | null) => (editor === null ? t('labels.descriptionChanged.someone') : `@${editor}`);

export async function announceDescriptionChanges(changes: readonly DescriptionChange[]): Promise<void> {
	const reading = document.hasFocus() ? focusedTaskId() : null;
	const news = changes.filter((c) => c.taskId !== reading);
	const first = news[0];
	if (first === undefined || !preferences.value.notifyDescriptions || deepWork.phase.name === 'working') return;
	const line = (c: DescriptionChange) => `${c.reference} · ${c.title}`;
	if (news.length === 1) await notifyDesktop(t('labels.descriptionChanged.by', { editor: editorName(first.editor) }), line(first), `detail:${first.taskId}`);
	else await notifyDesktop(t('labels.descriptionChanged.many', { count: news.length }), news.slice(0, MAX_LISTED).map(line).join('\n'), 'open');
}
