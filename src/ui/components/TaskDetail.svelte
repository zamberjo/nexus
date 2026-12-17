<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Boxes,
		Clock,
		GitPullRequest,
		Send,
		WifiOff,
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
		logMinutes,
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
	import LabelChip from './LabelChip.svelte';
	import Avatar from './Avatar.svelte';
	import DatePicker from './DatePicker.svelte';
	import GitHubMarkdown from './GitHubMarkdown.svelte';
	import type { GitHubIssueConversation, RecentPullRequest } from '#core/application/ports/github';
	import { PR_STATE_LABEL } from '../tones';
	import { showToast } from '../toasts.svelte';
	import { syncAllProjects, syncStatus } from '../sync-status.svelte';
	import { actionFor } from '../shortcuts';
	import { age } from '../github-inbox-format';
	import EstimatePicker from './EstimatePicker.svelte';

	/**
	 * Detalle de una tarea (rediseño 1.1). En el panel va en una columna con
	 * orden fijo: cabecera, barra de acciones, propiedades en dos columnas, PRs,
	 * descripción, tiempo y comentarios. A pantalla completa, en dos: título,
	 * descripción y comentarios a la izquierda; acciones, propiedades, PRs y
	 * tiempo en una columna de 320 px. «Completar» es el único primario y va
	 * fijo abajo.
	 */
	let { taskId, layout = 'full' }: { taskId: string; layout?: 'drawer' | 'full' } = $props();
	const inDrawer = $derived(layout === 'drawer');

	/** «Imputar tiempo» está plegado: el histórico se ve siempre, los formularios al pedirlos (I). */
	let logOpen = $state(false);
	/** En el panel, una descripción larga se recorta hasta «Mostrar todo». */
	let descriptionOpen = $state(false);
	let descriptionBox = $state<HTMLElement | null>(null);
	let descriptionTall = $state(false);
	let commentDraft = $state('');
	let commentSending = $state(false);
	let commentError = $state<string | null>(null);

	$effect(() => {
		void conversation;
		const box = descriptionBox;
		if (box === null) return;
		queueMicrotask(() => (descriptionTall = box.scrollHeight > 260));
	});

	async function sendComment() {
		const t = task;
		if (t === null || t.github === null || commentDraft.trim() === '' || commentSending) return;
		commentSending = true;
		const app = await nexus();
		if (app.isErr()) return;
		const sent = await app.value.inbox.comment.execute(t.github.issue.nodeId, 'issue', commentDraft, false);
		commentSending = false;
		if (sent.isErr()) {
			commentError = sent.error.kind === 'NetworkError' ? 'No se pudo publicar: sin conexión. El texto sigue aquí.' : `No se pudo publicar: ${errorMessage(sent.error)}`;
			return;
		}
		commentError = null;
		commentDraft = '';
		await loadConversation(t.id.value);
	}

	async function planToday(t: Task) {
		const failure = await planForDay([t.id.value], null);
		error = failure === null ? null : errorMessage(failure);
		if (failure === null) showToast({ kind: 'info', message: `«${t.title.value}» en el plan de hoy`, action: null });
	}

	async function quickLog(t: Task, minutes: number) {
		if (await act(() => logMinutes(t.id.value, minutes))) showToast({ kind: 'info', message: `${formatMinutes(minutes)} imputados a «${t.title.value}»`, action: null });
	}

	const toggleComplete = (t: Task) => act(() => (t.isCompleted ? reopenTask(t.id.value) : completeTask(t.id.value, t.title.value)));

	function onKeydown(event: KeyboardEvent) {
		const t = task;
		if (t === null || event.defaultPrevented) return;
		if (document.querySelector('[data-testid="palette"]') !== null) return;
		if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]') !== null) return;
		const action = actionFor<() => void>(
			{
				'ctrl+enter': () => void act(() => toggleTaskTimer(t.id.value)),
				p: () => void planToday(t),
				i: () => (logOpen = !logOpen),
				x: () => void toggleComplete(t),
				r: () => {
					if (syncStatus.problem !== null) void syncAllProjects();
				}
			},
			event
		);
		if (action === null) return;
		event.preventDefault();
		action();
	}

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

	const field = 'nx-field nx-field-sm';
	const button = 'nx-btn nx-btn-secondary';
</script>

<svelte:window onkeydown={onKeydown} />

{#if loading}
	<div class="flex flex-col gap-4" data-testid="detail-loading">
		<div class="flex flex-col gap-2"><span class="nx-skeleton h-3 w-28"></span><span class="nx-skeleton h-5 w-4/5"></span></div>
		<div class="flex gap-2"><span class="nx-skeleton h-7 w-28"></span><span class="nx-skeleton h-7 w-24"></span></div>
		<div class="grid grid-cols-2 gap-x-4 gap-y-2.5">
			{#each [0, 1, 2, 3, 4, 5] as i (i)}<span class="nx-skeleton h-5"></span>{/each}
		</div>
		<span class="nx-skeleton h-24"></span>
		<span class="nx-skeleton h-16"></span>
	</div>
{:else if notFound}
	<p class="text-[13px] text-text-3" data-testid="detail-not-found">Esta tarea no existe o se ha quitado de Nexus.</p>
{:else if task !== null}
	{@const t = task}
	{@const running = timer.running?.taskId === t.id.value}

	{#snippet sectionTitle(title: string, extra: import('svelte').Snippet | null = null)}
		<div class="flex h-[22px] items-center gap-2">
			<h2 class="text-xs font-semibold">{title}</h2>
			<div class="flex-1"></div>
			{#if extra !== null}{@render extra()}{/if}
		</div>
	{/snippet}

	{#snippet header()}
		<div class="flex flex-col gap-2">
			<div class="flex flex-wrap items-center gap-2">
				{#if t.github !== null}
					<span class="num text-[15px] font-semibold tracking-[-0.01em] text-text-2" data-testid="detail-issue">{t.github.issue.toString()}</span>
					<button type="button" class="nx-btn nx-btn-ghost nx-btn-sm" onclick={() => act(() => openOnGitHub(t.id.value))} data-tip="Abrir la issue en el navegador (O)" data-testid="detail-open-github"
						><ExternalLink size={13} strokeWidth={1.75} aria-hidden="true" />Abrir en GitHub <Kbd keys={['O']} /></button
					>
				{:else}
					<span class="text-[15px] font-semibold text-text-3" data-testid="detail-issue">tarea local</span>
				{/if}
			</div>
			<h1 class="{inDrawer ? 'text-xl' : 'text-2xl'} leading-snug font-semibold tracking-[-0.015em] {t.isCompleted ? 'text-text-3 line-through' : ''}" data-testid="detail-title">{t.title.value}</h1>
		</div>
	{/snippet}

	{#snippet syncBanner()}
		{#if syncStatus.problem !== null && t.github !== null}
			<div class="flex items-center gap-3 rounded-lg bg-err-bg px-3 py-2.5 text-[12.5px]" role="alert" data-testid="detail-sync-error">
				<WifiOff size={16} strokeWidth={1.75} class="flex-none text-err" aria-hidden="true" />
				<span class="min-w-0 flex-1"
					>No se pudo actualizar #{t.github.issue.number.value} desde GitHub: {syncStatus.problem}.{syncStatus.lastRunAt === null ? '' : ` Ves la copia de las ${formatTime(syncStatus.lastRunAt)};`} tus cambios se enviarán al reconectar.</span
				>
				<button type="button" class="nx-btn nx-btn-secondary nx-btn-sm" data-tip="Volver a sincronizar con GitHub ahora (R)" onclick={() => syncAllProjects()} data-testid="detail-sync-retry"
					><RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />Reintentar <Kbd keys={['R']} /></button
				>
			</div>
		{/if}
	{/snippet}

	{#snippet actionBar()}
		<div class="flex items-center gap-2" data-testid="detail-action-bar">
			<button
				data-tip={running ? 'Pausar: cierra el bloque de tiempo en curso (Ctrl ↵)' : 'Cronometrar: abre un bloque de tiempo en esta tarea y para el cronómetro que hubiera (Ctrl ↵)'}
				type="button"
				class="nx-btn nx-btn-secondary {running ? 'border-ok/40 text-ok' : ''}"
				onclick={() => act(() => toggleTaskTimer(t.id.value))}
				data-testid="detail-timer"
				data-running={running}
				>{#if running}<Pause size={14} strokeWidth={2} aria-hidden="true" />Pausar{:else}<Play size={14} strokeWidth={2} aria-hidden="true" />Cronometrar{/if} <Kbd keys={['Ctrl', '↵']} /></button
			>
			<button data-tip="Añadir la tarea al plan de hoy (P)" type="button" class="nx-btn nx-btn-secondary" onclick={() => planToday(t)} data-testid="detail-plan"
				><CalendarPlus size={14} strokeWidth={1.75} aria-hidden="true" />Para hoy <Kbd keys={['P']} /></button
			>
		</div>
	{/snippet}

	{#snippet prop(Icon: typeof Hash, label: string, testId: string, body: import('svelte').Snippet, wide = false)}
		<div class="flex min-h-[30px] min-w-0 items-center gap-2 {wide && inDrawer ? 'col-span-2' : ''}" data-testid={testId}>
			<span class="flex w-[92px] flex-none items-center gap-1.5 text-xs text-text-3" data-testid="detail-cell-label"><Icon size={13} strokeWidth={1.75} aria-hidden="true" />{label}</span>
			<div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-[12.5px]">{@render body()}</div>
		</div>
	{/snippet}

	{#snippet props()}
		<div class="grid {inDrawer ? 'grid-cols-2' : 'grid-cols-1'} gap-x-4 gap-y-0.5" data-testid="detail-props">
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
			{@render prop(Columns3, 'Columna', 'detail-cell-column', columnBody)}
			{#snippet priorityBody()}
				<select id="detail-priority" aria-label="Prioridad" class="{field} max-w-full" value={t.priority.level} onchange={(e) => act(() => editTask(t.id.value, { priority: e.currentTarget.value }))} data-testid="detail-priority">
					{#if priorityOptions.length > 0}
						<option value="none">Sin prioridad</option>
						{#each priorityOptions as o (o.optionId)}<option value={o.level}>{o.name}</option>{/each}
					{:else}
						{#each PRIORITY_LEVELS as level (level)}<option value={level}>{PRIORITY_LABEL[level]}</option>{/each}
					{/if}
				</select>
			{/snippet}
			{@render prop(Flag, 'Prioridad', 'detail-cell-priority', priorityBody)}
			{#snippet estimateBody()}
				<EstimatePicker value={t.estimate?.minutes ?? null} testId="detail-estimate" onpick={(m) => act(() => setEstimate(t.id.value, m === null ? '' : String(m)))} />
			{/snippet}
			{@render prop(Gauge, 'Estimación', 'detail-cell-estimate', estimateBody)}
			{#snippet dueBody()}
				{#key t.dueDate?.iso}
					<DatePicker value={t.dueDate?.iso ?? null} testId="detail-due" label="Fecha límite" clearable onpick={(day) => act(() => editTask(t.id.value, { dueDate: day }))} />
				{/key}
			{/snippet}
			{@render prop(CalendarDays, 'Fecha límite', 'detail-cell-due', dueBody, true)}
			{#each t.details.fields as f (f.name)}
				{#snippet fieldBody()}<span class="truncate" data-tip="{f.name}: {f.value}" data-testid="detail-field-value">{f.value}</span>{/snippet}
				{@render prop(fieldIcon(f.name), f.name, 'detail-field', fieldBody)}
			{/each}
			{#if t.details.assignees.length > 0}
				{#snippet assigneesBody()}
					<span class="flex flex-none items-center">{#each t.details.assignees.slice(0, 3) as login, i (login)}<span class={i > 0 ? '-ml-1.5' : ''}><Avatar {login} /></span>{/each}</span>
					<span class="truncate text-text-2" data-tip={t.details.assignees.map((l) => `@${l}`).join(', ')}>@{t.details.assignees[0]}{t.details.assignees.length > 1 ? ` +${t.details.assignees.length - 1}` : ''}</span>
				{/snippet}
				{@render prop(Users, 'Asignada a', 'detail-cell-assignees', assigneesBody)}
			{/if}
			{#if t.details.labels.length > 0}
				{#snippet labelsBody()}{#each t.details.labels as label (label.name)}<LabelChip {label} />{/each}{/snippet}
				{@render prop(Tag, 'Labels', 'detail-cell-labels', labelsBody)}
			{/if}
		</div>
	{/snippet}

	{#snippet prs()}
		{#if t.github !== null}
			<section class="flex flex-col gap-2" data-testid="detail-prs">
				{#snippet linkButton()}
					<div class="relative">
						<button
							data-tip="Elegir una de tus PRs recientes (de cualquier repo) para vincularla a esta issue: aparece en «Development» y la cierra al mergear"
							type="button"
							class="nx-btn nx-btn-ghost nx-btn-sm"
							onclick={toggleRecentPrs}
							data-testid="detail-link-pr"><Plus size={13} strokeWidth={2} aria-hidden="true" />Vincular PR</button
						>
						{#if recentPrs !== null}
							<div class="absolute top-7 right-0 z-30 w-[380px] max-w-[80vw] rounded-lg border border-border bg-surface p-1.5 shadow-2" role="dialog" aria-label="PRs recientes" data-testid="recent-prs">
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
				{/snippet}
				{@render sectionTitle('Pull requests', linkButton)}
				{#each t.linkedPullRequests as pr (pr.nodeId)}
					<div class="flex min-w-0 items-center gap-2.5 rounded-lg border border-border bg-elevated px-3 py-[9px]">
						<PrBadge {pr} taskId={t.id.value} testId="detail-pr" />
						<span class="min-w-0 flex-1 truncate text-[12.5px] text-text-2" data-tip={pr.title}>{pr.branch ?? pr.title}</span>
						{#if pr.checks}<ChecksBadge checks={pr.checks} />{/if}
					</div>
				{:else}
					<p class="text-[12.5px] text-text-3" data-testid="detail-prs-empty"><GitPullRequest size={13} strokeWidth={1.75} class="mr-1 inline" aria-hidden="true" />Sin PRs vinculadas.</p>
				{/each}
			</section>
		{/if}
	{/snippet}

	{#snippet description()}
		{#if t.github !== null}
			<section class="flex flex-col gap-2" data-testid="detail-conversation">
				{#snippet copyButton()}
					{#if conversation.state === 'ready' && conversation.value.description.markdown.trim() !== ''}
						{@const markdown = conversation.value.description.markdown}
						<button
							type="button"
							class="nx-btn nx-btn-ghost nx-btn-sm"
							data-tip="Copiar la descripción en markdown, tal cual está escrita en GitHub"
							onclick={() => copyMarkdown(markdown, 'de la descripción')}
							data-testid="detail-copy-description"><Copy size={13} strokeWidth={1.75} aria-hidden="true" />Copiar markdown</button
						>
					{/if}
				{/snippet}
				{@render sectionTitle('Descripción', copyButton)}
				{#if conversation.state === 'loading'}
					<div class="flex flex-col gap-2 rounded-lg border border-border bg-elevated px-3.5 py-3" data-testid="conversation-loading">
						<span class="nx-skeleton h-3 w-3/4"></span><span class="nx-skeleton h-3 w-1/2"></span>
					</div>
				{:else if conversation.state === 'error'}
					<p class="flex items-center gap-2 text-[12.5px] text-text-3" data-testid="conversation-error">
						No se ha podido cargar de GitHub: {conversation.message}
						<button data-tip="Volver a pedir la descripción y los comentarios a GitHub" type="button" class="nx-btn nx-btn-ghost nx-btn-sm" onclick={() => loadConversation(t.id.value)}>Reintentar</button>
					</p>
				{:else if conversation.state === 'ready'}
					{@const c = conversation.value}
					{@const clamp = inDrawer && descriptionTall && !descriptionOpen}
					<div class="relative rounded-lg border border-border bg-elevated {inDrawer ? 'px-3.5 py-3' : 'px-[18px] py-3.5'}">
						<div bind:this={descriptionBox} class={clamp ? 'max-h-[240px] overflow-hidden' : ''}>
							{#if c.description.bodyHtml.trim() === ''}
								<p class="text-[12.5px] text-text-3" data-testid="detail-description-empty">Sin descripción.</p>
							{:else}
								<GitHubMarkdown html={c.description.bodyHtml} testId="detail-description" />
							{/if}
						</div>
						{#if inDrawer && descriptionTall}
							<div class="{clamp ? 'absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-elevated pt-8' : 'mt-1'} flex justify-end rounded-b-lg px-3 pb-1.5">
								<button
									type="button"
									class="nx-btn nx-btn-ghost nx-btn-sm text-accent"
									data-tip={clamp ? 'Enseñar la descripción entera' : 'Recortar la descripción'}
									onclick={() => (descriptionOpen = !descriptionOpen)}
									data-testid="detail-description-more">{clamp ? 'Mostrar todo' : 'Mostrar menos'}</button
								>
							</div>
						{/if}
					</div>
				{/if}
			</section>
		{/if}
	{/snippet}

	{#snippet comments()}
		{#if t.github !== null && conversation.state === 'ready'}
			{@const c = conversation.value}
			<section class="flex flex-col gap-2" data-testid="detail-comments">
				<div class="flex h-[22px] items-center gap-2">
					<h2 class="text-xs font-semibold">Comentarios · <span class="num" data-testid="detail-comment-count">{c.totalComments}</span></h2>
				</div>
				{#if c.totalComments > c.comments.length}
					<p class="text-[11.5px] text-text-3">Se ven los {c.comments.length} más recientes; el resto, en GitHub.</p>
				{/if}
				<ol class="flex flex-col gap-2.5">
					{#each c.comments as comment (comment.url)}
						<li class="flex gap-2.5" data-testid="detail-comment">
							{#if comment.author !== null}<span class="mt-0.5 flex-none"><Avatar login={comment.author} size={26} /></span>{:else}<span class="size-[26px] flex-none"></span>{/if}
							<div class="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-border bg-elevated px-3 py-2">
								<p class="flex items-center gap-2 text-xs">
									<span class="font-semibold" data-testid="comment-author">{comment.author ?? 'alguien'}</span>
									<span class="num text-text-3">{new Date(comment.createdAtEpochMs).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
									<span class="flex-1"></span>
									{#if comment.markdown.trim() !== ''}
										<button
											type="button"
											class="nx-icon-btn nx-icon-btn-sm"
											aria-label="Copiar el comentario en markdown"
											data-tip="Copiar este comentario en markdown"
											onclick={() => copyMarkdown(comment.markdown, 'del comentario')}
											data-testid="comment-copy"><Copy size={13} strokeWidth={1.75} /></button
										>
									{/if}
								</p>
								<GitHubMarkdown html={comment.bodyHtml} testId="comment-body" />
							</div>
						</li>
					{:else}
						<li class="text-[12.5px] text-text-3" data-testid="detail-comments-empty">Sin comentarios.</li>
					{/each}
				</ol>
				<form
					class="flex flex-col gap-2"
					onsubmit={(e) => {
						e.preventDefault();
						void sendComment();
					}}
					data-testid="detail-comment-form"
				>
					{#if commentError !== null}
						<p class="rounded-md bg-err-bg px-3 py-2 text-[12.5px] text-err" role="alert" data-testid="detail-comment-error">{commentError}</p>
					{/if}
					<textarea
						bind:value={commentDraft}
						onkeydown={(e) => {
							if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
								e.preventDefault();
								e.stopPropagation();
								void sendComment();
							}
						}}
						rows="2"
						placeholder="Escribe un comentario… (Markdown)"
						aria-label="Comentario"
						class="min-h-10 w-full resize-y rounded-lg border border-border-strong bg-surface px-3 py-2 text-[13px] outline-none placeholder:text-text-3 focus:border-accent-solid"
						data-testid="detail-comment-input"
					></textarea>
					{#if commentDraft.trim() !== ''}
						<div class="flex justify-end">
							<button type="submit" class="nx-btn nx-btn-secondary nx-btn-sm" disabled={commentSending} data-tip="Publicar el comentario en la issue de GitHub (Ctrl ↵)" data-testid="detail-comment-send"
								><Send size={13} strokeWidth={1.75} aria-hidden="true" />Comentar <Kbd keys={['Ctrl', '↵']} /></button
							>
						</div>
					{/if}
				</form>
			</section>
		{/if}
	{/snippet}

	{#snippet timeSection()}
		{@const closedMs = (time?.entries ?? []).reduce((sum, e) => sum + (e.endedAt === null || e.range === null ? 0 : e.range.durationMs), 0)}
		{@const blockMs = running && timer.running !== null ? Math.max(0, now - timer.running.startedAtEpochMs) : 0}
		{@const totalMs = closedMs + blockMs}
		{@const estimateMs = t.estimate === null ? null : t.estimate.minutes * 60_000}
		{@const blocks = (time?.entries ?? []).length}
		<section class="flex flex-col gap-2">
			{@render sectionTitle('Tiempo')}
			<div class="flex flex-col gap-2.5 rounded-lg border px-3.5 py-3 {running ? 'border-ok/30 bg-ok-bg' : 'border-border bg-elevated'}" data-testid="detail-time-hero">
				<div class="flex flex-wrap items-center gap-3.5">
					<div class="flex flex-col gap-px">
						<span class="text-[11.5px] text-text-3">Tiempo total</span>
						<span class="num {inDrawer ? 'text-2xl' : 'text-[26px]'} leading-tight font-semibold tracking-[-0.02em] {running ? 'text-ok' : ''}" data-testid="detail-total" data-ms={totalMs}>{formatClock(totalMs)}</span>
					</div>
					<div class="flex-1"></div>
					<div class="flex flex-col gap-px">
						<span class="text-[11.5px] text-text-3">Histórico</span>
						<span class="text-[12.5px] text-text-2"><span class="num" data-testid="detail-tracked">{formatMinutes(time?.trackedMinutes ?? 0)}</span> · {blocks} {blocks === 1 ? 'bloque' : 'bloques'}</span>
					</div>
					<button
						type="button"
						class="nx-btn nx-btn-secondary"
						aria-expanded={logOpen}
						data-tip={logOpen ? 'Ocultar los formularios para imputar tiempo (I)' : 'Imputar tiempo a mano: una duración (45, 1h30) o un bloque con horas exactas (I)'}
						onclick={() => (logOpen = !logOpen)}
						data-testid="detail-log-toggle"><Clock size={14} strokeWidth={1.75} aria-hidden="true" />Imputar <Kbd keys={['I']} /><ChevronDown size={13} strokeWidth={1.75} class={logOpen ? 'rotate-180' : ''} aria-hidden="true" /></button
					>
				</div>
				{#if running && timer.running !== null}
					<p class="flex items-center gap-1.5 text-xs text-ok"><span class="size-[7px] rounded-full bg-ok" aria-hidden="true"></span>Cronometrando · <span class="num" data-testid="detail-block">{formatClock(blockMs)}</span> en este bloque</p>
				{/if}
				{#if estimateMs !== null}
					{@const ratio = estimateMs === 0 ? 1 : totalMs / estimateMs}
					<div class="h-1.5 overflow-hidden rounded-full bg-hover" aria-hidden="true">
						<div class="h-full rounded-full {ratio > 1 ? 'bg-err' : running ? 'bg-ok' : 'bg-accent-solid'}" style="width: {Math.min(100, ratio * 100)}%"></div>
					</div>
					<p class="num -mt-1 text-[11.5px] {ratio > 1 ? 'text-err' : 'text-text-3'}" data-testid="detail-vs-estimate">
						{Math.round(ratio * 100)}% de {formatMinutes(t.estimate!.minutes)} estimadas{ratio > 1 ? ` · ${formatMinutes((totalMs - estimateMs) / 60_000)} de más` : ''}
					</p>
				{/if}
				<div class="h-px bg-border"></div>
				<div class="flex flex-wrap items-center gap-1.5">
					{#each QUICK_MINUTES as m (m)}
						<button
							type="button"
							class="num inline-flex h-6 items-center rounded-full border border-border-strong px-[9px] text-xs text-text-2 hover:bg-hover hover:text-text"
							data-tip="Imputar {formatMinutes(m)} que terminan ahora"
							onclick={() => quickLog(t, m)}
							data-testid="detail-quick"
							data-minutes={m}>+{formatMinutes(m)}</button
						>
					{/each}
				</div>
			</div>

			{#if logOpen}
				<form class="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-[12.5px]" onsubmit={logQuick} data-testid="quick-log">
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
					<input class="{field} num w-20" placeholder="1h30" bind:value={quick.duration} aria-label="Tiempo a imputar" data-testid="quick-log-duration" />
					<DatePicker bind:value={quick.date} testId="quick-log-date" label="Día" />
					<button
						type="submit"
						data-tip="Guarda un bloque con ese tiempo: hoy termina ahora; otro día empieza donde acaba lo ya imputado ese día (o a las 09:00)"
						class="nx-btn nx-btn-secondary"
						disabled={quickRange === null}
						data-testid="quick-log-add">Imputar</button
					>
					{#if quickRange !== null}
						<span class="num text-text-3" data-testid="quick-log-preview">{formatTime(quickRange.start)} – {formatTime(quickRange.end)}</span>
					{/if}
				</form>
				<form class="flex flex-wrap items-center gap-2 text-xs text-text-3" onsubmit={addBlock}>
					<span>Con horas exactas</span>
					<DatePicker bind:value={newBlock.date} testId="entry-new-date" label="Día del bloque" />
					<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="9:00" bind:value={newBlock.start} onblur={() => (newBlock.start = normalizeClock(newBlock.start))} aria-label="Hora de inicio del bloque" data-testid="entry-new-start" />
					<span>–</span>
					<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="10:30" bind:value={newBlock.end} onblur={() => (newBlock.end = normalizeClock(newBlock.end))} aria-label="Hora de fin del bloque" data-testid="entry-new-end" />
					<span class="num w-14 text-text-3" data-testid="entry-new-preview">{preview(newBlock.date, newBlock.start, newBlock.end)}</span>
					<input placeholder="nota" class={field} bind:value={newBlock.note} aria-label="Nota del bloque" data-testid="entry-new-note" />
					<button data-tip="Añadir este bloque al tiempo imputado de la tarea" type="submit" class="nx-btn nx-btn-secondary" data-testid="entry-new-add">Añadir</button>
				</form>
			{/if}

			<ul class="overflow-hidden rounded-lg border border-border" data-testid="detail-history">
				{#each time?.entries ?? [] as entry (entry.id.value)}
					<li class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2 text-[12.5px] last:border-b-0" data-testid="time-entry">
						{#if editing?.id === entry.id.value}
							<form class="flex flex-wrap items-center gap-2" onsubmit={saveEdit}>
								<DatePicker bind:value={editing.date} testId="entry-date" />
								<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="9:00" bind:value={editing.start} onblur={() => editing && (editing.start = normalizeClock(editing.start))} aria-label="Hora de inicio" data-testid="entry-start" />
								<span class="text-text-3">–</span>
								<input class="{field} num w-16 text-center" inputmode="numeric" placeholder="10:30" bind:value={editing.end} onblur={() => editing && (editing.end = normalizeClock(editing.end))} aria-label="Hora de fin" data-testid="entry-end" />
								<span class="num w-14 text-text-3" data-testid="entry-preview">{preview(editing.date, editing.start, editing.end)}</span>
								<input placeholder="nota" class={field} bind:value={editing.note} aria-label="Nota" data-testid="entry-note" />
								<button data-tip="Guardar el bloque corregido" type="submit" class="nx-btn nx-btn-secondary" data-testid="entry-save">Guardar</button>
								<button data-tip="Descartar los cambios del bloque" type="button" class="nx-btn nx-btn-ghost" onclick={() => (editing = null)}>Cancelar</button>
							</form>
						{:else}
							<span class="num w-36 text-text-2" data-testid="entry-range"
								>{dayLabel(entry.startedAt.epochMs)} {formatTime(entry.startedAt.epochMs)} – {entry.endedAt === null ? 'en marcha' : formatTime(entry.endedAt.epochMs)}</span
							>
							<span class="rounded-sm border border-border px-1 text-[10.5px] text-text-3">{entry.source === 'timer' ? 'cronómetro' : 'manual'}</span>
							<span class="min-w-0 flex-1 truncate text-text-3">{entry.note ?? ''}</span>
							<span class="num w-16 text-right" data-testid="entry-duration">{entry.range === null ? '' : formatMinutes(entry.range.durationMs / 60_000)}</span>
							{#if entry.endedAt !== null}
								<button
									data-tip="Corregir el día, las horas o la nota de este bloque"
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
								<button
									data-tip="Borrar este bloque de tiempo (se puede deshacer)"
									type="button"
									class="text-xs text-text-3 hover:text-err"
									onclick={() => act(() => deleteBlock(entry.id.value, { taskId: t.id.value, start: entry.startedAt.epochMs, end: entry.endedAt!.epochMs, note: entry.note }))}
									data-testid="entry-delete">Borrar</button
								>
							{/if}
						{/if}
					</li>
				{:else}
					<li class="px-3 py-3 text-center text-xs text-text-3" data-testid="entries-empty">Sin tiempo imputado. Cronometra o usa +15m, +30m…</li>
				{/each}
			</ul>
		</section>
	{/snippet}

	{#snippet footer()}
		<div
			class="sticky bottom-0 z-10 flex h-14 flex-none items-center gap-2.5 border-t border-border bg-surface {inDrawer ? '-mx-5 px-5' : '-mx-8 px-8'}"
			data-testid="detail-actions"
		>
			<span class="text-xs text-text-3" data-testid="detail-edited">{age(t.updatedAt.epochMs, now) === 'ahora' ? 'Editada ahora mismo' : `Última edición hace ${age(t.updatedAt.epochMs, now)}`}</span>
			<div class="flex-1"></div>
			<button
				data-tip={t.isCompleted ? 'Reabrir: la tarea vuelve a Pendientes (X)' : 'Marca la tarea como hecha: sale de Pendientes, queda tachada en el plan y se para su cronómetro. No cierra la issue en GitHub (X)'}
				type="button"
				class="inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-[13px] font-semibold {t.isCompleted ? 'bg-err text-on-err hover:bg-err/90' : 'bg-ok text-on-ok hover:bg-ok/90'}"
				onclick={() => toggleComplete(t)}
				data-testid="detail-complete"
				data-completed={t.isCompleted}
				>{#if t.isCompleted}<RotateCcw size={14} strokeWidth={2} aria-hidden="true" />Reabrir{:else}<Check size={14} strokeWidth={2.25} aria-hidden="true" />Completar{/if}</button
			>
		</div>
	{/snippet}

	{#if inDrawer}
		<div class="flex flex-col gap-4 pb-5" data-testid="detail-body" data-layout="drawer">
			{@render header()}
			{@render syncBanner()}
			{@render actionBar()}
			{@render props()}
			{@render prs()}
			{@render description()}
			{@render timeSection()}
			{@render comments()}
		</div>
	{:else}
		<div class="flex items-start gap-6 pb-6" data-testid="detail-body" data-layout="full">
			<div class="flex min-w-0 flex-1 flex-col gap-5">
				{@render header()}
				{@render syncBanner()}
				{@render description()}
				{@render comments()}
			</div>
			<div class="flex w-[320px] flex-none flex-col gap-[18px] border-l border-border pl-6" data-testid="detail-side">
				{@render actionBar()}
				{@render props()}
				{@render prs()}
				{@render timeSection()}
			</div>
		</div>
	{/if}
	{@render footer()}
{/if}

{#if error !== null}
	<p class="mt-4 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="detail-error">{error}</p>
{/if}
