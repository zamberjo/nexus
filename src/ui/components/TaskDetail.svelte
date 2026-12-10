<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Boxes,
		CalendarDays,
		CalendarPlus,
		Check,
		ChevronDown,
		Columns3,
		Copy,
		ExternalLink,
		Flag,
		Gauge,
		Hash,
		MessageSquare,
		Pause,
		Play,
		Plus,
		Repeat,
		RotateCcw,
		Tag,
		Timer,
		Users
	} from '@lucide/svelte';
	import { copyText } from '../clipboard';
	import Kbd from './Kbd.svelte';
	import { ValidationError, type AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import type { PriorityOption } from '#core/domain/project/github-project-config';
	import type { TaskTime } from '#core/application/timetracking/time-blocks';
	import { PRIORITY_LEVELS } from '#core/domain/task/task-priority';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { dataVersion } from '../data-version.svelte';
	import { timer } from '../timer.svelte';
	import { blockRange, formatClock, formatMinutes, formatTime, parseClock, parseDuration, toClockInput, toLocalDate } from '../format';
	import { quickBlock } from '../quick-log';
	import {
		adjustBlock,
		completeTask,
		deleteBlock,
		editTask,
		logBlock,
		moveTask,
		openOnGitHub,
		planForDay,
		reopenTask,
		setEstimate,
		toggleTaskTimer
	} from '../task-actions';
	import ColumnChip from './ColumnChip.svelte';
	import PrBadge from './PrBadge.svelte';
	import ChecksBadge from './ChecksBadge.svelte';
	import BranchTag from './BranchTag.svelte';
	import LabelChip from './LabelChip.svelte';
	import Avatar from './Avatar.svelte';
	import DatePicker from './DatePicker.svelte';
	import GitHubMarkdown from './GitHubMarkdown.svelte';
	import type { GitHubIssueConversation, RecentPullRequest } from '#core/application/ports/github';
	import { PR_STATE_LABEL } from '../tones';
	import { showToast } from '../toasts.svelte';
	import { syncAllProjects } from '../sync-status.svelte';
	import EstimatePicker from './EstimatePicker.svelte';

	// Detalle de una tarea (drawer o pantalla completa): propiedades, PRs, cronómetro y bloques de tiempo.
	let { taskId, inDrawer = false }: { taskId: string; /** En el drawer la barra de abajo ocupa todo el ancho del panel. */ inDrawer?: boolean } = $props();

	/** «Imputar tiempo» está plegado: el histórico se ve siempre, los formularios al pedirlos. */
	let logOpen = $state(false);

	async function copyMarkdown(markdown: string, what: string) {
		const copied = await copyText(markdown);
		showToast(copied ? { kind: 'info', message: `Markdown ${what} copiado`, action: null } : { kind: 'error', message: 'No se pudo copiar al portapapeles', action: null });
	}

	/** Icono de un campo del Project según su nombre. */
	function fieldIcon(name: string) {
		if (/sprint|iteraci/i.test(name)) return Repeat;
		if (/spent|tiempo|time|horas/i.test(name)) return Timer;
		if (/domain|dominio|área|area|component|team|equipo/i.test(name)) return Boxes;
		return Hash;
	}

	let task = $state<Task | null>(null);
	let time = $state<TaskTime | null>(null);
	let columns = $state<readonly KanbanColumn[]>([]);
	/** Opciones del campo de prioridad del Project de la tarea (P0, P1…); vacío si no tiene. */
	let priorityOptions = $state<readonly PriorityOption[]>([]);
	/** PRs recientes para vincular: `null` mientras la lista está cerrada. */
	let recentPrs = $state<{ state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; list: readonly RecentPullRequest[] } | null>(null);

	async function toggleRecentPrs() {
		if (recentPrs !== null) {
			recentPrs = null;
			return;
		}
		recentPrs = { state: 'loading' };
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.tasks.recentPullRequests.execute();
		if (recentPrs === null) return;
		recentPrs = result.isErr() ? { state: 'error', message: errorMessage(result.error) } : { state: 'ready', list: result.value };
	}

	async function linkPr(prNodeId: string, label: string) {
		recentPrs = null;
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.tasks.linkPullRequest.execute(taskId, prNodeId);
		if (result.isErr()) {
			error = errorMessage(result.error);
			return;
		}
		showToast({ kind: 'info', message: `${label} vinculada: aparece en «Development» de la issue`, action: null });
		// La PR llega a la tarea con la descarga.
		void syncAllProjects();
	}

	/** Descripción y comentarios de la issue: se piden a GitHub al abrir la tarea. */
	let conversation = $state<{ state: 'loading' } | { state: 'none' } | { state: 'error'; message: string } | { state: 'ready'; value: GitHubIssueConversation }>({
		state: 'loading'
	});

	async function loadConversation(id: string) {
		conversation = { state: 'loading' };
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.tasks.conversation.execute(id);
		if (id !== taskId) return;
		conversation = result.isErr()
			? { state: 'error', message: errorMessage(result.error) }
			: result.value === null
				? { state: 'none' }
				: { state: 'ready', value: result.value };
	}

	// Solo al cambiar de tarea (no en cada cambio de datos): es una petición a GitHub.
	$effect(() => {
		void loadConversation(taskId);
	});
	let loading = $state(true);
	let error = $state<string | null>(null);
	let notFound = $state(false);
	let now = $state(Date.now());
	/** Bloque en edición, con los valores del formulario. */
	let editing = $state<{ id: string; date: string; start: string; end: string; note: string } | null>(null);
	let newBlock = $state({ date: toLocalDate(Date.now()), start: '', end: '', note: '' });
	/** «Imputar» rápido: día y duración (`45`, `1h30`); el bloque lo coloca `quickBlock`. */
	let quick = $state({ date: toLocalDate(Date.now()), duration: '' });
	const QUICK_MINUTES = [15, 30, 60, 120];
	const quickRange = $derived.by(() => {
		const minutes = parseDuration(quick.duration);
		if (minutes === null) return null;
		const entries = (time?.entries ?? []).flatMap((e) => (e.endedAt === null ? [] : [{ start: e.startedAt.epochMs, end: e.endedAt.epochMs }]));
		return quickBlock({ date: quick.date, minutes, nowEpochMs: now, entries });
	});

	async function logQuick(event: SubmitEvent) {
		event.preventDefault();
		const r = quickRange;
		if (r === null) return act(async () => new ValidationError('duration', 'escribe cuánto tiempo, p. ej. 45, 1h o 1h30'));
		if (await act(() => logBlock(taskId, r.start, r.end, null))) quick = { date: quick.date, duration: '' };
	}

	const PRIORITY_LABEL: Record<string, string> = { none: 'Sin prioridad', low: 'Baja', medium: 'Media', high: 'Alta', urgent: 'Urgente' };

	onMount(() => {
		const tick = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(tick);
	});

	async function load(id: string) {
		const app = await nexus();
		if (app.isErr()) return;
		const found = await app.value.tasks.get.execute(id);
		loading = false;
		if (found.isErr()) {
			notFound = found.error.kind === 'NotFoundError';
			error = notFound ? null : errorMessage(found.error);
			task = null;
			return;
		}
		notFound = false;
		task = found.value;
		const entries = await app.value.timer.entries.execute(id);
		if (entries.isOk()) time = entries.value;
		const configId = found.value.github?.projectConfigId ?? null;
		if (configId !== null) {
			const configs = await app.value.github.projects.configured.execute();
			const config = configs.isOk() ? configs.value.find((c) => c.id.value === configId) : undefined;
			columns = config?.columns ?? [];
			priorityOptions = config?.priority.options ?? [];
		} else {
			columns = [];
			priorityOptions = [];
		}
	}

	$effect(() => {
		void dataVersion.value;
		void load(taskId);
	});

	async function act(action: () => Promise<AppError | null>): Promise<boolean> {
		const failure = await action();
		error = failure === null ? null : errorMessage(failure);
		return failure === null;
	}

	/** Pasa el día y las horas del formulario a epoch ms, o devuelve el error de validación. */
	function range(date: string, start: string, end: string): { start: number; end: number } | AppError {
		return blockRange(date, start, end) ?? new ValidationError('timeEntry', 'indica la hora de inicio y de fin, p. ej. 9:00 y 10:30');
	}

	/** Duración que tendrá el bloque, mientras se escribe. */
	function preview(date: string, start: string, end: string): string {
		const r = blockRange(date, start, end);
		return r === null || r.end <= r.start ? '' : formatMinutes((r.end - r.start) / 60_000);
	}

	/** Deja la hora escrita como `hh:mm` al salir del campo (`930` → `09:30`). */
	function normalizeClock(text: string): string {
		const minutes = parseClock(text);
		return minutes === null ? text : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
	}

	async function saveEdit(event: SubmitEvent) {
		event.preventDefault();
		if (editing === null) return;
		const { id, note } = editing;
		const r = range(editing.date, editing.start, editing.end);
		if ('kind' in r) return act(async () => r);
		if (await act(() => adjustBlock(id, r.start, r.end, note))) editing = null;
	}

	async function addBlock(event: SubmitEvent) {
		event.preventDefault();
		const r = range(newBlock.date, newBlock.start, newBlock.end);
		if ('kind' in r) return act(async () => r);
		if (await act(() => logBlock(taskId, r.start, r.end, newBlock.note.trim() === '' ? null : newBlock.note))) {
			newBlock = { date: newBlock.date, start: '', end: '', note: '' };
		}
	}

	const dayLabel = (epochMs: number) => {
		const d = new Date(epochMs);
		const today = new Date();
		const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
		if (d.toDateString() === today.toDateString()) return 'Hoy';
		if (d.toDateString() === yesterday.toDateString()) return 'Ayer';
		return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
	};

	const field = 'h-7 rounded-md border border-border bg-surface px-2 text-[12.5px] text-text hover:border-border-strong focus:border-accent';
	const button = 'inline-flex h-7 items-center gap-1.5 rounded-md border border-border-strong px-2.5 text-[12.5px] font-medium hover:bg-hover';
</script>

{#if loading}
	<div class="flex flex-col gap-3" data-testid="detail-loading">
		<div class="nx-skeleton h-6 w-3/4"></div>
		<div class="nx-skeleton h-4 w-1/3"></div>
		<div class="nx-skeleton mt-4 h-32"></div>
		<div class="nx-skeleton h-24"></div>
	</div>
{:else if notFound}
	<p class="text-[13px] text-text-3" data-testid="detail-not-found">Esta tarea no existe o se ha quitado de Nexus.</p>
{:else if task !== null}
	{@const t = task}
	{@const running = timer.running?.taskId === t.id.value}
	<div class="flex flex-wrap items-center gap-3">
		{#if t.github !== null}
			<span class="num text-[15px] font-semibold tracking-[-0.01em] text-text-2" data-testid="detail-issue">{t.github.issue.toString()}</span>
			<button
				type="button"
				class="inline-flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-[12px] text-text-2 hover:border-border-strong hover:text-text"
				onclick={() => act(() => openOnGitHub(t.id.value))}
				data-tip="Abrir la issue en el navegador (o)"
				data-testid="detail-open-github"><ExternalLink size={12} aria-hidden="true" />Abrir en GitHub <Kbd keys={['o']} /></button
			>
			{#if t.details.commentCount > 0}<span class="inline-flex items-center gap-1 text-xs text-text-3"><MessageSquare size={13} strokeWidth={1.75} aria-hidden="true" />{t.details.commentCount} comentarios</span>{/if}
		{:else}
			<span class="text-[15px] font-semibold text-text-3" data-testid="detail-issue">tarea local</span>
		{/if}
	</div>
	<h1 class="mt-1.5 text-[19px] leading-snug font-semibold tracking-[-0.01em] {t.isCompleted ? 'text-text-3 line-through' : ''}" data-testid="detail-title">
		{t.title.value}
	</h1>

	{#snippet cell(Icon: typeof Hash, label: string, testId: string, body: import('svelte').Snippet)}
		<div class="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-surface px-2.5 py-2" data-testid={testId}>
			<span class="flex items-center gap-1.5 text-[10.5px] font-medium tracking-wide text-text-3 uppercase" data-testid="detail-cell-label"><Icon size={12} strokeWidth={1.75} aria-hidden="true" />{label}</span>
			<div class="flex min-h-7 min-w-0 flex-wrap items-center gap-1.5 text-[12.5px]">{@render body()}</div>
		</div>
	{/snippet}

	<div class="mt-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2" data-testid="detail-props">
		{#snippet columnBody()}
			{#if t.github?.projectConfigId}
				<ColumnChip
					current={t.kanbanColumn}
					{columns}
					onMove={(optionId) =>
						act(() => moveTask(t.id.value, optionId, t.kanbanColumn === null ? null : { fromOptionId: t.kanbanColumn.optionId, toName: columns.find((c) => c.optionId === optionId)?.name ?? '' }))}
				/>
				<span class="hidden" data-testid="detail-column">{t.kanbanColumn?.name ?? ''}</span>
			{:else}
				<span class="text-text-3">tarea local</span>
			{/if}
		{/snippet}
		{@render cell(Columns3, 'Columna', 'detail-cell-column', columnBody)}
		{#snippet priorityBody()}
			<select id="detail-priority" aria-label="Prioridad" class="{field} w-full" value={t.priority.level} onchange={(e) => act(() => editTask(t.id.value, { priority: e.currentTarget.value }))} data-testid="detail-priority">
				{#if priorityOptions.length > 0}
					<option value="none">Sin prioridad</option>
					{#each priorityOptions as o (o.optionId)}<option value={o.level}>{o.name}</option>{/each}
				{:else}
					{#each PRIORITY_LEVELS as level (level)}<option value={level}>{PRIORITY_LABEL[level]}</option>{/each}
				{/if}
			</select>
		{/snippet}
		{@render cell(Flag, 'Prioridad', 'detail-cell-priority', priorityBody)}
		{#snippet estimateBody()}
			<EstimatePicker value={t.estimate?.minutes ?? null} testId="detail-estimate" onpick={(m) => act(() => setEstimate(t.id.value, m === null ? '' : String(m)))} />
		{/snippet}
		{@render cell(Gauge, 'Estimación', 'detail-cell-estimate', estimateBody)}
		{#snippet dueBody()}
			{#key t.dueDate?.iso}
				<DatePicker value={t.dueDate?.iso ?? null} testId="detail-due" label="Fecha límite" clearable onpick={(day) => act(() => editTask(t.id.value, { dueDate: day }))} />
			{/key}
		{/snippet}
		{@render cell(CalendarDays, 'Fecha límite', 'detail-cell-due', dueBody)}
		{#each t.details.fields as f (f.name)}
			{#snippet fieldBody()}<span class="truncate" data-tip="{f.name}: {f.value}" data-testid="detail-field-value">{f.value}</span>{/snippet}
			{@render cell(fieldIcon(f.name), f.name, 'detail-field', fieldBody)}
		{/each}
		{#if t.details.assignees.length > 0}
			{#snippet assigneesBody()}
				{#each t.details.assignees as login (login)}<span class="inline-flex items-center gap-1"><Avatar {login} /><span class="truncate text-text-2">@{login}</span></span>{/each}
			{/snippet}
			{@render cell(Users, 'Asignada a', 'detail-cell-assignees', assigneesBody)}
		{/if}
		{#if t.details.labels.length > 0}
			{#snippet labelsBody()}{#each t.details.labels as label (label.name)}<LabelChip {label} />{/each}{/snippet}
			{@render cell(Tag, 'Labels', 'detail-cell-labels', labelsBody)}
		{/if}
		{#snippet planBody()}
			<button data-tip="Añadir la tarea al plan de hoy" type="button" class="{button} h-7 px-2" onclick={() => act(() => planForDay([t.id.value], null))} data-testid="detail-plan"
				><Plus size={13} strokeWidth={2} aria-hidden="true" />Para hoy</button
			>
		{/snippet}
		{@render cell(CalendarPlus, 'Plan', 'detail-cell-plan', planBody)}
	</div>

	{#if t.github !== null}
		<section class="mt-6" data-testid="detail-prs">
			<div class="mb-2 flex items-center gap-2">
				<h2 class="text-xs font-semibold text-text-2">Pull requests <span class="num font-normal text-text-3">{t.linkedPullRequests.length}</span></h2>
				<div class="relative ml-auto">
					<button
						data-tip="Elegir una de tus PRs recientes (de cualquier repo) para vincularla a esta issue: aparece en «Development» y la cierra al mergear"
						type="button"
						class="{button} h-6 px-2 text-[12px]"
						onclick={toggleRecentPrs}
						data-testid="detail-link-pr"><Plus size={12} aria-hidden="true" />Vincular PR</button
					>
					{#if recentPrs !== null}
						<div class="absolute top-7 right-0 z-30 w-[380px] rounded-lg border border-border bg-surface p-1.5 shadow-2" role="dialog" aria-label="PRs recientes" data-testid="recent-prs">
							{#if recentPrs.state === 'loading'}
								<p class="px-2 py-1.5 text-[12.5px] text-text-3">Buscando tus PRs recientes…</p>
							{:else if recentPrs.state === 'error'}
								<p class="px-2 py-1.5 text-[12.5px] text-err">{recentPrs.message}</p>
							{:else}
								{@const candidates = recentPrs.list.filter((p) => !t.linkedPullRequests.some((l) => l.nodeId === p.nodeId))}
								{#each candidates as pr (pr.nodeId)}
									<button
										type="button"
										class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-hover"
										data-tip="Vincular {pr.repository}#{pr.number} a esta issue"
										onclick={() => linkPr(pr.nodeId, `${pr.repository}#${pr.number}`)}
										data-testid="recent-pr"
										data-pr-id={pr.nodeId}
										><span class="num flex-none text-text-3">{pr.repository}#{pr.number}</span><span class="min-w-0 flex-1 truncate" data-testid="recent-pr-title">{pr.title}</span><span
											class="flex-none text-[11px] text-text-3">{PR_STATE_LABEL[pr.state]}</span
										></button
									>
								{:else}
									<p class="px-2 py-1.5 text-[12.5px] text-text-3" data-testid="recent-prs-empty">No tienes PRs recientes sin vincular.</p>
								{/each}
							{/if}
						</div>
					{/if}
				</div>
			</div>
			{#if t.linkedPullRequests.length > 0}
				<ul class="overflow-hidden rounded-lg border border-border">
					{#each t.linkedPullRequests as pr (pr.nodeId)}
						<li class="flex flex-col gap-1 border-b border-border px-3 py-2 last:border-b-0">
							<div class="flex items-center gap-2">
								<PrBadge {pr} taskId={t.id.value} testId="detail-pr" />
								<span class="truncate text-[12.5px]">{pr.title}</span>
							</div>
							<div class="flex items-center gap-3">
								{#if pr.branch}<BranchTag branch={pr.branch} />{/if}
								{#if pr.checks}<ChecksBadge checks={pr.checks} />{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	{#if t.github !== null}
		<section class="mt-6" data-testid="detail-conversation">
			<div class="flex items-center gap-2">
				<h2 class="text-xs font-semibold text-text-2">Descripción</h2>
				{#if conversation.state === 'ready' && conversation.value.description.markdown.trim() !== ''}
					{@const markdown = conversation.value.description.markdown}
					<button
						type="button"
						class="ml-auto inline-flex h-6 items-center gap-1.5 rounded-md border border-border px-2 text-[11.5px] text-text-2 hover:border-border-strong hover:text-text"
						data-tip="Copiar la descripción en markdown, tal cual está escrita en GitHub"
						onclick={() => copyMarkdown(markdown, 'de la descripción')}
						data-testid="detail-copy-description"><Copy size={12} strokeWidth={1.75} aria-hidden="true" />Copiar markdown</button
					>
				{/if}
			</div>
			{#if conversation.state === 'loading'}
				<div class="mt-2 space-y-2" data-testid="conversation-loading">
					<div class="nx-skeleton h-3 w-3/4 rounded"></div>
					<div class="nx-skeleton h-3 w-1/2 rounded"></div>
				</div>
			{:else if conversation.state === 'error'}
				<p class="mt-2 flex items-center gap-2 text-[12.5px] text-text-3" data-testid="conversation-error">
					No se ha podido cargar de GitHub: {conversation.message}
					<button data-tip="Volver a pedir la descripción y los comentarios a GitHub" type="button" class="underline hover:text-text" onclick={() => loadConversation(t.id.value)}
						>Reintentar</button
					>
				</p>
			{:else if conversation.state === 'ready'}
				{@const c = conversation.value}
				<div class="mt-2 rounded-lg border border-border bg-surface px-4 py-3">
					{#if c.description.bodyHtml.trim() === ''}
						<p class="text-[12.5px] text-text-3" data-testid="detail-description-empty">Sin descripción.</p>
					{:else}
						<GitHubMarkdown html={c.description.bodyHtml} testId="detail-description" />
					{/if}
				</div>
				<h2 class="mt-5 text-xs font-semibold text-text-2">
					Comentarios <span class="num font-normal text-text-3" data-testid="detail-comment-count">{c.totalComments}</span>
				</h2>
				{#if c.totalComments > c.comments.length}
					<p class="mt-1 text-[11.5px] text-text-3">Se ven los {c.comments.length} más recientes; el resto, en GitHub.</p>
				{/if}
				<ol class="mt-2 space-y-3">
					{#each c.comments as comment (comment.url)}
						<li class="rounded-lg border border-border bg-surface" data-testid="detail-comment">
							<p class="flex items-center gap-2 border-b border-border px-4 py-2 text-[12px] text-text-3">
								{#if comment.author !== null}<Avatar login={comment.author} />{/if}
								<span class="font-medium text-text-2" data-testid="comment-author">{comment.author ?? 'alguien'}</span>
								<span class="num">{new Date(comment.createdAtEpochMs).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
								{#if comment.markdown.trim() !== ''}
									<button
										type="button"
										class="ml-auto inline-flex size-6 items-center justify-center rounded-md text-text-3 hover:bg-hover hover:text-text"
										aria-label="Copiar el comentario en markdown"
										data-tip="Copiar este comentario en markdown"
										onclick={() => copyMarkdown(comment.markdown, 'del comentario')}
										data-testid="comment-copy"><Copy size={13} strokeWidth={1.75} /></button
									>
								{/if}
							</p>
							<div class="px-4 py-3"><GitHubMarkdown html={comment.bodyHtml} testId="comment-body" /></div>
						</li>
					{:else}
						<li class="text-[12.5px] text-text-3" data-testid="detail-comments-empty">Sin comentarios.</li>
					{/each}
				</ol>
			{/if}
		</section>
	{/if}

	{@const closedMs = (time?.entries ?? []).reduce((sum, e) => sum + (e.endedAt === null || e.range === null ? 0 : e.range.durationMs), 0)}
	{@const blockMs = running && timer.running !== null ? Math.max(0, now - timer.running.startedAtEpochMs) : 0}
	{@const totalMs = closedMs + blockMs}
	{@const estimateMs = t.estimate === null ? null : t.estimate.minutes * 60_000}
	<section class="mt-6 rounded-xl border px-4 py-3.5 {running ? 'border-ok/30 bg-ok-bg' : 'border-border'}" data-testid="detail-time-hero">
		<div class="flex items-center gap-4">
			<div class="min-w-0 flex-1">
				<p class="text-[11.5px] font-medium text-text-3">Tiempo total</p>
				<p class="num text-[34px] leading-tight font-semibold tracking-[-0.02em] {running ? 'text-ok' : 'text-text'}" data-testid="detail-total" data-ms={totalMs}>
					{formatClock(totalMs)}
				</p>
				<p class="mt-0.5 flex items-center gap-1.5 text-[12px] {running ? 'text-ok' : 'text-text-3'}">
					{#if running && timer.running !== null}
						<span class="size-[7px] rounded-full bg-ok" aria-hidden="true"></span>Cronometrando · <span class="num" data-testid="detail-block">{formatClock(blockMs)}</span> en este bloque
					{:else}
						Cronómetro parado
					{/if}
				</p>
			</div>
			<button data-tip={running ? 'Pausar: cierra el bloque de tiempo en curso (Ctrl .)' : 'Iniciar: abre un bloque de tiempo en esta tarea y para el cronómetro que hubiera'}
				type="button"
				class="{button} h-9 px-4 text-[13px] {running ? 'border-transparent bg-ok/15 text-ok' : ''}"
				onclick={() => act(() => toggleTaskTimer(t.id.value))}
				data-testid="detail-timer"
				data-running={running}
				>{#if running}<Pause size={14} strokeWidth={2} aria-hidden="true" />Pausar{:else}<Play size={14} strokeWidth={2} aria-hidden="true" />Iniciar{/if}</button
			>
		</div>
		{#if estimateMs !== null}
			{@const ratio = estimateMs === 0 ? 1 : totalMs / estimateMs}
			<div class="mt-3 h-1.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
				<div class="h-full rounded-full {ratio > 1 ? 'bg-err' : running ? 'bg-ok' : 'bg-accent-solid'}" style="width: {Math.min(100, ratio * 100)}%"></div>
			</div>
			<p class="num mt-1.5 text-[11.5px] {ratio > 1 ? 'text-err' : 'text-text-3'}" data-testid="detail-vs-estimate">
				{Math.round(ratio * 100)}% de {formatMinutes(t.estimate!.minutes)} estimadas{ratio > 1 ? ` · ${formatMinutes((totalMs - estimateMs) / 60_000)} de más` : ''}
			</p>
		{/if}
	</section>

	<section class="mt-6">
		<h2 class="flex items-baseline gap-2 text-xs font-semibold text-text-2">
			Histórico de tiempo
			<span class="num text-xs font-normal text-text" data-testid="detail-tracked">{formatMinutes(time?.trackedMinutes ?? 0)}</span>
			<span class="font-normal text-text-3">total</span>
		</h2>
		<ul class="mt-2 overflow-hidden rounded-lg border border-border">
			{#each time?.entries ?? [] as entry (entry.id.value)}
				<li class="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2 text-[12.5px] last:border-b-0" data-testid="time-entry">
					{#if editing?.id === entry.id.value}
						<form class="flex flex-wrap items-center gap-2" onsubmit={saveEdit}>
							<DatePicker bind:value={editing.date} testId="entry-date" />
							<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="9:00" bind:value={editing.start} onblur={() => editing && (editing.start = normalizeClock(editing.start))} aria-label="Hora de inicio" data-testid="entry-start" />
							<span class="text-text-3">–</span>
							<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="10:30" bind:value={editing.end} onblur={() => editing && (editing.end = normalizeClock(editing.end))} aria-label="Hora de fin" data-testid="entry-end" />
							<span class="num w-14 text-text-3" data-testid="entry-preview">{preview(editing.date, editing.start, editing.end)}</span>
							<input placeholder="nota" class={field} bind:value={editing.note} aria-label="Nota" data-testid="entry-note" />
							<button data-tip="Guardar el bloque corregido" type="submit" class="{button} border-transparent bg-accent-solid text-on-accent hover:bg-accent-solid" data-testid="entry-save">Guardar</button>
							<button data-tip="Descartar los cambios del bloque" type="button" class="text-text-3 hover:text-text" onclick={() => (editing = null)}>Cancelar</button>
						</form>
					{:else}
						<span class="num w-36 text-text-2" data-testid="entry-range"
							>{dayLabel(entry.startedAt.epochMs)} {formatTime(entry.startedAt.epochMs)} – {entry.endedAt === null ? 'en marcha' : formatTime(entry.endedAt.epochMs)}</span
						>
						<span class="rounded-sm border border-border px-1 text-[10.5px] text-text-3">{entry.source === 'timer' ? 'cronómetro' : 'manual'}</span>
						<span class="min-w-0 flex-1 truncate text-text-3">{entry.note ?? ''}</span>
						<span class="num w-16 text-right" data-testid="entry-duration">{entry.range === null ? '' : formatMinutes(entry.range.durationMs / 60_000)}</span>
						{#if entry.endedAt !== null}
							<button data-tip="Corregir el día, las horas o la nota de este bloque"
								type="button"
								class="text-xs text-text-3 hover:text-text"
								onclick={() =>
									(editing = {
										id: entry.id.value,
										date: toLocalDate(entry.startedAt.epochMs),
										start: toClockInput(entry.startedAt.epochMs),
										end: toClockInput(entry.endedAt!.epochMs),
										note: entry.note ?? ''
									})}
								data-testid="entry-edit">Corregir</button
							>
							<button data-tip="Borrar este bloque de tiempo (se puede deshacer)"
								type="button"
								class="text-xs text-text-3 hover:text-err"
								onclick={() =>
									act(() =>
										deleteBlock(entry.id.value, { taskId: t.id.value, start: entry.startedAt.epochMs, end: entry.endedAt!.epochMs, note: entry.note })
									)}
								data-testid="entry-delete">Borrar</button
							>
						{/if}
					{/if}
				</li>
			{:else}
				<li class="px-3 py-4 text-center text-xs text-text-3" data-testid="entries-empty">Sin tiempo imputado. Inicia el cronómetro o añade un bloque.</li>
			{/each}
		</ul>

		<button
			type="button"
			class="mt-2 inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] text-text-2 hover:bg-hover hover:text-text"
			aria-expanded={logOpen}
			data-tip={logOpen ? 'Ocultar los formularios para imputar tiempo' : 'Imputar tiempo a mano: una duración (45, 1h30) o un bloque con horas exactas'}
			onclick={() => (logOpen = !logOpen)}
			data-testid="detail-log-toggle"><Plus size={13} strokeWidth={2} aria-hidden="true" />Imputar tiempo<ChevronDown size={13} strokeWidth={1.75} class={logOpen ? 'rotate-180' : ''} aria-hidden="true" /></button
		>
		{#if logOpen}
		<form class="mt-1 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-[12.5px]" onsubmit={logQuick} data-testid="quick-log">
			<span class="font-medium text-text-2">Imputar</span>
			{#each QUICK_MINUTES as m (m)}
				<button
					type="button"
					data-tip="Poner {formatMinutes(m)}; luego «Imputar» lo guarda"
					class="num inline-flex h-7 items-center rounded-full border px-2.5 {parseDuration(quick.duration) === m ? 'border-accent bg-accent-bg text-accent' : 'border-border text-text-2 hover:border-border-strong hover:text-text'}"
					onclick={() => (quick.duration = formatMinutes(m))}
					data-testid="quick-log-preset"
					data-minutes={m}>{formatMinutes(m)}</button
				>
			{/each}
			<input
				class="{field} num w-20"
				placeholder="1h30"
				bind:value={quick.duration}
				aria-label="Tiempo a imputar"
				data-testid="quick-log-duration"
			/>
			<DatePicker bind:value={quick.date} testId="quick-log-date" label="Día" />
			<button
				type="submit"
				data-tip="Guarda un bloque con ese tiempo: hoy termina ahora; otro día empieza donde acaba lo ya imputado ese día (o a las 09:00)"
				class="{button} border-transparent bg-accent-solid text-on-accent hover:bg-accent-solid disabled:opacity-40"
				disabled={quickRange === null}
				data-testid="quick-log-add">Imputar</button
			>
			{#if quickRange !== null}
				<span class="num text-text-3" data-testid="quick-log-preview">{formatTime(quickRange.start)} – {formatTime(quickRange.end)}</span>
			{/if}
		</form>
		<form class="mt-3 flex flex-wrap items-center gap-2 text-xs text-text-3" onsubmit={addBlock}>
			<span>Con horas exactas</span>
			<DatePicker bind:value={newBlock.date} testId="entry-new-date" label="Día del bloque" />
			<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="9:00" bind:value={newBlock.start} onblur={() => (newBlock.start = normalizeClock(newBlock.start))} aria-label="Hora de inicio del bloque" data-testid="entry-new-start" />
			<span>–</span>
			<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="10:30" bind:value={newBlock.end} onblur={() => (newBlock.end = normalizeClock(newBlock.end))} aria-label="Hora de fin del bloque" data-testid="entry-new-end" />
			<span class="num w-14 text-text-3" data-testid="entry-new-preview">{preview(newBlock.date, newBlock.start, newBlock.end)}</span>
			<input placeholder="nota" class={field} bind:value={newBlock.note} aria-label="Nota del bloque" data-testid="entry-new-note" />
			<button data-tip="Añadir este bloque al tiempo imputado de la tarea" type="submit" class={button} data-testid="entry-new-add">Añadir</button>
		</form>
		{/if}
	</section>

	<div
		class="sticky bottom-0 z-10 mt-6 flex items-center justify-end gap-2 border-t border-border py-2.5 {inDrawer ? '-mx-5 bg-elevated px-5' : 'bg-surface'}"
		data-testid="detail-actions"
	>
		<button
			data-tip={t.isCompleted ? 'Reabrir: la tarea vuelve a Pendientes' : 'Marca la tarea como hecha: sale de Pendientes, queda tachada en el plan y se para su cronómetro. No cierra la issue en GitHub'}
			type="button"
			class="inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-[13px] font-semibold {t.isCompleted ? 'bg-err text-on-err hover:bg-err/90' : 'bg-ok text-on-ok hover:bg-ok/90'}"
			onclick={() => act(() => (t.isCompleted ? reopenTask(t.id.value) : completeTask(t.id.value, t.title.value)))}
			data-testid="detail-complete"
			data-completed={t.isCompleted}
			>{#if t.isCompleted}<RotateCcw size={14} strokeWidth={2} aria-hidden="true" />Reabrir{:else}<Check size={14} strokeWidth={2.25} aria-hidden="true" />Completar{/if}</button
		>
	</div>
{/if}

{#if error !== null}
	<p class="mt-4 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="detail-error">{error}</p>
{/if}
