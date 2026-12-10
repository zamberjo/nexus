<script lang="ts">
	import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Pencil, Plus, RotateCcw, Sparkles, TriangleAlert, WifiOff, X } from '@lucide/svelte';
	import { openTask } from '../ui/drawer';
	import { syncAllProjects, syncStatus } from '../ui/sync-status.svelte';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import type { DayView } from '#core/application/planning/day-view';
	import type { AutoScheduleSkipReason } from '#core/domain/planning/daily-auto-schedule-policy';
	import { nexus } from '../ui/nexus';
	import { errorMessage } from '../ui/error-message';
	import { dataVersion } from '../ui/data-version.svelte';
	import { timer } from '../ui/timer.svelte';
	import { actionFor } from '../ui/shortcuts';
	import { formatLongDate, formatMinutes, formatTime, shiftDate } from '../ui/format';
	import {
		changeCapacity,
		completeTask,
		createTask,
		openOnGitHub,
		logMinutes,
		moveTask,
		planForDay,
		reopenTask,
		reorder,
		setEstimate,
		toggleTaskTimer,
		unplan
	} from '../ui/task-actions';
	import TaskRow from '../ui/components/TaskRow.svelte';
	import PlanAdd from '../ui/components/PlanAdd.svelte';
	import Kbd from '../ui/components/Kbd.svelte';
	import DensityToggle from '../ui/components/DensityToggle.svelte';
	import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
	import { priorityName } from '../ui/priority-name';
	import { densityOf, toggleDensity } from '../ui/density.svelte';

	// Vista Hoy: el plan del día con su capacidad, la propuesta automática y lo pendiente.
	let date = $state<string | null>(null);
	let view = $state<DayView | null>(null);
	let openTasks = $state<readonly Task[]>([]);
	let columnsByConfig = $state<Record<string, readonly KanbanColumn[]>>({});
	let projects = $state<readonly GitHubProjectConfig[]>([]);
	let pendingV = false;
	const density = $derived(densityOf('today'));
	let proposal = $state<{
		toSchedule: readonly Task[];
		skipped: readonly { task: Task; reason: AutoScheduleSkipReason }[];
		remainingAfter: string;
	} | null>(null);
	let status = $state('abriendo la base de datos…');
	let error = $state<string | null>(null);
	let newTitle = $state('');
	let selectedId = $state<string | null>(null);
	let capacityInput = $state<HTMLInputElement | null>(null);

	const SKIP_REASON: Record<AutoScheduleSkipReason, string> = { no_estimate: 'sin estimar', does_not_fit: 'no cabe' };

	const planIds = $derived(new Set(view?.tasks.map((t) => t.id.value) ?? []));
	const pending = $derived(openTasks.filter((t) => !planIds.has(t.id.value)));
	const isToday = $derived(date === null);
	/** Orden de navegación con j/k: primero el plan, luego lo pendiente. */
	const ordered = $derived([...(view?.tasks ?? []), ...pending]);

	async function load(day: string | null) {
		const app = await nexus();
		if (app.isErr()) {
			status = `sin base de datos: ${app.error.message}`;
			return;
		}
		const loaded = await app.value.planning.dayView.execute(day);
		if (loaded.isErr()) {
			status = loaded.error.message;
			return;
		}
		view = loaded.value;
		const v = loaded.value;
		status = `${day === null ? 'hoy ' : ''}${v.date.iso} · ${v.tasks.length} tareas · ${v.usage.capacity.format()} de capacidad`;
		(await app.value.github.projects.configured.execute()).match({
			ok: (configs) => {
				columnsByConfig = Object.fromEntries(configs.map((c) => [c.id.value, c.columns]));
				projects = configs;
			},
			err: (e) => {
				status = e.message;
			}
		});
		(await app.value.tasks.search.execute('is:open')).match({
			ok: (tasks) => {
				openTasks = tasks;
			},
			err: (e) => {
				status = e.message;
			}
		});
	}

	// Al montar, al cambiar de día y cada vez que cambian datos (sincronización, paleta, cronómetro).
	$effect(() => {
		void dataVersion.value;
		void load(date);
	});

	async function act(action: () => Promise<AppError | null>): Promise<boolean> {
		const failure = await action();
		error = failure === null ? null : errorMessage(failure);
		return failure === null;
	}

	async function propose() {
		error = null;
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.planning.proposeAutoSchedule.execute(date);
		if (result.isErr()) {
			error = errorMessage(result.error);
			return;
		}
		const byId = new Map(openTasks.map((t) => [t.id.value, t]));
		proposal = {
			toSchedule: result.value.toSchedule.flatMap((id) => byId.get(id.value) ?? []),
			skipped: result.value.skipped.flatMap((s) => {
				const task = byId.get(s.taskId.value);
				return task === undefined ? [] : [{ task, reason: s.reason }];
			}),
			remainingAfter: result.value.remainingAfter.format()
		};
	}

	async function acceptProposal() {
		if (proposal === null) return;
		const ids = proposal.toSchedule.map((t) => t.id.value);
		if (await act(() => planForDay(ids, date))) proposal = null;
	}

	/** Alta rápida en Pendientes: Enter crea la tarea (al plan se añade con `PlanAdd`). */
	async function addTask(event: SubmitEvent) {
		event.preventDefault();
		const title = newTitle.trim();
		if (title === '') return;
		const created = await createTask(title);
		if ('error' in created) {
			error = errorMessage(created.error);
			return;
		}
		newTitle = '';
		error = null;
	}

	const columnsOf = (task: Task) => (task.github?.projectConfigId ? (columnsByConfig[task.github.projectConfigId] ?? []) : []);

	function move(offset: number) {
		if (ordered.length === 0) return;
		const index = ordered.findIndex((t) => t.id.value === selectedId);
		const next = index === -1 ? (offset > 0 ? 0 : ordered.length - 1) : Math.min(Math.max(index + offset, 0), ordered.length - 1);
		selectedId = ordered[next]!.id.value;
	}

	function withSelected(action: (task: Task) => void) {
		const task = ordered.find((t) => t.id.value === selectedId);
		if (task !== undefined) action(task);
	}

	function reorderSelected(offset: number) {
		withSelected((task) => {
			const index = view?.tasks.findIndex((t) => t.id.value === task.id.value) ?? -1;
			if (index !== -1) void act(() => reorder(task.id.value, Math.max(0, index + offset), date));
		});
	}

	/** Quita del plan recordando la posición, para que "Deshacer" la deje donde estaba. */
	const unplanTask = (task: Task) =>
		unplan(task.id.value, date, view?.tasks.findIndex((t) => t.id.value === task.id.value) ?? null);

	/** Mueve de columna con "Deshacer" a la columna de antes. */
	const moveWithUndo = (task: Task, optionId: string) =>
		moveTask(
			task.id.value,
			optionId,
			task.kanbanColumn === null ? null : { fromOptionId: task.kanbanColumn.optionId, toName: columnsOf(task).find((c) => c.optionId === optionId)?.name ?? '' }
		);

	/**
	 * Soltar una fila del plan sobre otra: el plan se reordena en pantalla al
	 * momento y después se guarda; si falla, se vuelve a leer lo guardado.
	 */
	async function dropInPlan(draggedId: string, toIndex: number) {
		if (view === null) return;
		const dragged = view.tasks.find((t) => t.id.value === draggedId);
		if (dragged === undefined) return;
		const rest = view.tasks.filter((t) => t.id.value !== draggedId);
		view = { ...view, tasks: [...rest.slice(0, toIndex), dragged, ...rest.slice(toIndex)] };
		if (!(await act(() => reorder(draggedId, toIndex, date)))) await load(date);
	}

	function focusEstimate() {
		withSelected((task) =>
			document.querySelector<HTMLButtonElement>(`[data-task-id="${task.id.value}"] [data-testid="task-estimate"]`)?.click()
		);
	}

	const SHORTCUTS: Record<string, () => void> = {
		j: () => move(1),
		arrowdown: () => move(1),
		k: () => move(-1),
		arrowup: () => move(-1),
		enter: () => withSelected((t) => void openTask(t.id.value)),
		'ctrl+enter': () => withSelected((t) => void act(() => toggleTaskTimer(t.id.value))),
		i: () =>
			withSelected((t) => {
				if (planIds.has(t.id.value)) document.querySelector<HTMLButtonElement>(`[data-testid="plan-row"][data-task-id="${t.id.value}"] [data-testid="task-log"]`)?.click();
			}),
		arrowleft: () => (date = shiftDate(view?.date.iso ?? '', -1)),
		arrowright: () => (date = shiftDate(view?.date.iso ?? '', 1)),
		r: () => {
			if (syncStatus.problem !== null) void syncAllProjects();
		},
		x: () => withSelected((t) => void act(() => (t.isCompleted ? reopenTask(t.id.value) : completeTask(t.id.value, t.title.value)))),
		p: () => withSelected((t) => void act(() => (planIds.has(t.id.value) ? unplanTask(t) : planForDay([t.id.value], date)))),
		e: focusEstimate,
		o: () => withSelected((t) => void act(() => openOnGitHub(t.id.value))),
		c: () => capacityInput?.focus(),
		'alt+arrowup': () => reorderSelected(-1),
		'alt+arrowdown': () => reorderSelected(1),
		v: () => {
			pendingV = true;
			setTimeout(() => (pendingV = false), 1200);
		}
	};

	function onKeydown(event: KeyboardEvent) {
		// Con la paleta o el drawer abiertos, las teclas son suyas.
		if (document.querySelector('[data-testid="palette"], [data-testid="drawer"]') !== null) return;
		// Enter sobre un enlace o botón con foco hace lo suyo.
		if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.closest('a, button') !== null) return;
		if (pendingV && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === 'd') {
			pendingV = false;
			event.preventDefault();
			void toggleDensity('today');
			return;
		}
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	const button = 'nx-btn nx-btn-secondary';
	const iconButton = 'nx-icon-btn border-border-strong';
</script>

<svelte:window onkeydown={onKeydown} />

<main class="mx-auto flex min-h-full max-w-[1040px] flex-col px-7 pt-5">
	<p class="sr-only" data-testid="db-status">{status}</p>

	<div class="mb-4 flex items-center gap-3">
		<div class="flex flex-col gap-0.5">
			<span class="text-xs text-text-3">{isToday ? 'Hoy' : 'Día'}</span>
			<h1 class="text-xl font-semibold tracking-[-0.015em] first-letter:uppercase" data-testid="day-title">
				{view === null ? '' : formatLongDate(view.date.iso)}
			</h1>
		</div>
		<div class="flex-1"></div>
		<div class="flex items-center gap-1">
			<button data-tip="Ver el plan del día anterior (←)" type="button" class={iconButton} aria-label="Día anterior" onclick={() => (date = shiftDate(view?.date.iso ?? '', -1))} data-testid="day-prev"
				><ChevronLeft size={15} strokeWidth={1.75} /></button
			>
			<button data-tip="Volver al plan de hoy"
				type="button"
				class="{button} {isToday ? 'text-text-3' : ''}"
				disabled={isToday}
				onclick={() => (date = null)}
				data-testid="day-today">hoy</button
			>
			<button data-tip="Ver el plan del día siguiente (→)" type="button" class={iconButton} aria-label="Día siguiente" onclick={() => (date = shiftDate(view?.date.iso ?? '', 1))} data-testid="day-next"
				><ChevronRight size={15} strokeWidth={1.75} /></button
			>
		</div>
		<DensityToggle view="today" hint />
		<button data-tip="Propone qué tareas caben en la capacidad del día según su columna y su estimación; luego la aceptas o la descartas" type="button" class="nx-btn {view !== null && view.tasks.length === 0 ? 'nx-btn-secondary' : 'nx-btn-primary'}" onclick={propose} data-testid="plan-propose"><Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />Proponer plan</button>
	</div>

	{#if syncStatus.problem !== null}
		<div class="mb-3 flex items-center gap-3 rounded-lg bg-err-bg px-3.5 py-2.5 text-[12.5px]" role="alert" data-testid="day-sync-error">
			<WifiOff size={18} strokeWidth={1.75} class="flex-none text-err" aria-hidden="true" />
			<div class="flex min-w-0 flex-1 flex-col">
				<span class="font-semibold">No se pudo sincronizar con GitHub</span>
				<span class="text-text-2"
					>{syncStatus.problem}.{syncStatus.lastRunAt === null ? '' : ` Muestro lo guardado a las ${formatTime(syncStatus.lastRunAt)}.`} El tiempo imputado se sube al reconectar; lo demás funciona sin red.</span
				>
			</div>
			<button type="button" class="nx-btn nx-btn-secondary" data-tip="Volver a sincronizar con GitHub ahora (R)" onclick={() => syncAllProjects()} data-testid="day-sync-retry"
				><RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />Reintentar <Kbd keys={['R']} /></button
			>
		</div>
	{/if}

	{#if view === null}
		<section class="flex flex-col gap-2.5 rounded-lg border border-border bg-elevated px-4 py-3.5" data-testid="day-loading">
			<div class="flex gap-6">{#each [0, 1, 2] as i (i)}<div class="nx-skeleton h-7 w-[70px]"></div>{/each}</div>
			<div class="nx-skeleton h-2 w-full"></div>
		</section>
		{#each ['Plan del día', 'Pendientes'] as section, s (section)}
			<div class="mt-[18px] mb-2 flex items-center gap-2"><h2 class="text-[12.5px] font-semibold">{section}</h2><span class="flex-1"></span><span class="nx-skeleton h-2.5 w-[60px]"></span></div>
			<div class="overflow-hidden rounded-lg border border-border bg-elevated">
				{#each s === 0 ? [62, 48, 70, 40] : [54, 66, 44] as width, i (i)}
					<div class="flex h-9 items-center gap-2.5 border-b border-border pr-3.5 pl-7 last:border-b-0">
						<span class="nx-skeleton size-4"></span><span class="nx-skeleton h-[11px]" style="width: {width}%"></span><span class="flex-1"></span><span class="nx-skeleton h-[18px] w-[100px]"></span><span class="nx-skeleton h-[11px] w-[52px]"></span><span class="nx-skeleton size-7 rounded-full"></span>
					</div>
				{/each}
			</div>
		{/each}
	{:else}
		{@const usage = view.usage}
		{@const capacity = usage.capacity.minutes}
		{@const planned = usage.planned.minutes}
		{@const scale = Math.max(capacity, planned, 1)}
		<section class="flex flex-col gap-2.5 rounded-lg border border-border bg-elevated px-4 py-3.5" data-testid="capacity">
			<div class="flex items-end gap-[18px]">
				<div class="flex flex-col gap-0.5">
					<span class="text-[11.5px] text-text-3">Planificado</span>
					<span class="num text-xl font-semibold tracking-[-0.02em] {planned === 0 ? 'text-text-3' : ''}" data-testid="capacity-planned">{usage.planned.format()}</span>
				</div>
				<label class="flex flex-col gap-[3px]">
					<span class="text-[11.5px] text-text-3">Capacidad</span>
					<span class="inline-flex h-7 items-center gap-1.5 rounded-md border border-dashed border-border-strong px-2">
						{#key capacity}
							<input
								bind:this={capacityInput}
								type="number"
								min="0"
								max="24"
								step="0.5"
								aria-label="Capacidad del día en horas (c)"
								class="num w-9 bg-transparent text-[15px] font-semibold outline-none"
								value={capacity / 60}
								onchange={(e) => {
									// Vacío no es "0 h": es que el usuario aún está escribiendo o lo ha borrado sin querer.
									const raw = e.currentTarget.value.trim();
									if (raw !== '') void act(() => changeCapacity(Math.round(Number(raw) * 60), date));
								}}
								data-testid="capacity-input"
							/>
						{/key}
						<span class="num -ml-1 text-[15px] font-semibold text-text-3">h</span>
						<Pencil size={13} strokeWidth={1.75} class="text-text-3" aria-hidden="true" />
						<Kbd keys={['C']} />
					</span>
				</label>
				{#if view.tasks.length > 0 || view.trackedOnDay > 0}
					<div class="flex flex-col gap-0.5">
						<span class="text-[11.5px] text-text-3">Imputado {isToday ? 'hoy' : 'ese día'}</span>
						<span class="num text-xl font-semibold tracking-[-0.02em] text-text-2" data-testid="capacity-tracked">{formatMinutes(view.trackedOnDay)}</span>
					</div>
				{/if}
				<div class="flex-1"></div>
				{#if usage.isOverloaded}
					<span class="inline-flex h-6 items-center gap-1.5 rounded-full bg-err-bg px-2.5 text-xs font-medium text-err" data-testid="capacity-overload"
						><TriangleAlert size={13} strokeWidth={2} aria-hidden="true" />{usage.overload.format()} de más</span
					>
				{:else if planned > 0}
					<span class="inline-flex h-6 items-center gap-1.5 rounded-full bg-ok-bg px-2.5 text-xs font-medium text-ok" data-testid="capacity-remaining"
						><CircleCheck size={13} strokeWidth={2} aria-hidden="true" />Caben {usage.remaining.format()} más</span
					>
				{/if}
			</div>
			<div class="relative h-2 rounded bg-hover" data-testid="capacity-bar" data-overloaded={usage.isOverloaded}>
				{#if planned > 0}
					<div class="absolute inset-y-0 left-0 bg-accent-solid {usage.isOverloaded ? 'rounded-l' : 'rounded'}" style="width: {(Math.min(planned, capacity) / scale) * 100}%"></div>
				{/if}
				{#if usage.isOverloaded}
					<div class="absolute inset-y-0 rounded-r bg-err" style="left: {(capacity / scale) * 100}%; width: {((planned - capacity) / scale) * 100}%"></div>
					<div class="absolute -top-[3px] -ml-px h-3.5 w-0.5 rounded-[1px] bg-text" style="left: {(capacity / scale) * 100}%" aria-hidden="true" data-testid="capacity-mark"></div>
				{/if}
			</div>
		</section>

		{#if proposal !== null}
			<section class="mt-4 rounded-lg border border-accent/40 bg-accent-bg p-4" data-testid="plan-proposal">
				<div class="flex items-center gap-2 text-[13px] font-semibold"><Sparkles size={14} strokeWidth={1.75} class="text-accent" aria-hidden="true" />Propuesta de plan</div>
				{#if proposal.toSchedule.length === 0}
					<p class="mt-2 text-text-2">No hay tareas estimadas que quepan en lo que queda del día.</p>
				{:else}
					<p class="mt-1 text-xs text-text-2">Entran {proposal.toSchedule.length} tareas; quedarían {proposal.remainingAfter} libres.</p>
					<ul class="mt-2 flex flex-col gap-1">
						{#each proposal.toSchedule as task (task.id.value)}
							<li class="flex items-center gap-2" data-testid="proposal-item">
								<span class="text-[13px]">{task.title.value}</span> <span class="num text-xs text-text-3">{formatMinutes(task.estimate?.minutes ?? 0)}</span>
							</li>
						{/each}
					</ul>
				{/if}
				{#if proposal.skipped.length > 0}
					<ul class="mt-2 flex flex-col gap-0.5 text-xs text-text-3">
						{#each proposal.skipped as skipped (skipped.task.id.value)}
							<li data-testid="proposal-skipped">{skipped.task.title.value} · {SKIP_REASON[skipped.reason]}</li>
						{/each}
					</ul>
				{/if}
				<div class="mt-3 flex gap-2">
					{#if proposal.toSchedule.length > 0}
						<button data-tip="Añadir las tareas propuestas al plan del día"
							type="button"
							class="nx-btn nx-btn-primary"
							onclick={acceptProposal}
							data-testid="plan-accept">Aceptar</button
						>
					{/if}
					<button data-tip="Descartar la propuesta sin cambiar el plan" type="button" class={button} onclick={() => (proposal = null)} data-testid="plan-discard">Descartar</button>
				</div>
			</section>
		{/if}

		<div class="mt-[18px] mb-2 flex items-baseline gap-2">
			<h2 class="text-[12.5px] font-semibold">Plan del día</h2>
			<span class="text-xs text-text-3" data-testid="plan-count">{view.tasks.length} {view.tasks.length === 1 ? 'tarea' : 'tareas'}</span>
			<div class="flex-1"></div>
			{#if view.tasks.length > 1}<span class="inline-flex items-center gap-1.5 text-[11.5px] text-text-3">Reordenar <Kbd keys={['Alt', '↑/↓']} /></span>{/if}
		</div>
		<div class="overflow-hidden rounded-lg border border-border bg-elevated">
			{#if view.tasks.length === 0}
				<div class="flex justify-center pt-[22px] pb-[26px]" data-testid="plan-empty">
					<div class="flex max-w-[360px] flex-col items-center gap-2.5 px-6 py-8 text-center">
						<span class="inline-flex size-11 items-center justify-center rounded-[10px] bg-hover text-text-2"><CalendarDays size={22} strokeWidth={1.75} aria-hidden="true" /></span>
						<p class="text-sm font-semibold">Tu día aún no tiene plan</p>
						<p class="text-[12.5px] leading-normal text-text-2">Pulsa P sobre una tarea de Pendientes o deja que Nexus proponga un plan que quepa en tus {view.usage.capacity.format()}.</p>
						<div class="mt-1 flex gap-2">
							<button type="button" data-tip="Propone qué tareas caben en la capacidad del día según su columna y su estimación; luego la aceptas o la descartas" class="nx-btn nx-btn-primary" onclick={propose} data-testid="plan-empty-propose"
								><Sparkles size={14} strokeWidth={1.75} aria-hidden="true" />Proponer plan</button
							>
							<button type="button" data-tip="Escribir el número de una issue o el título de una tarea para añadirla al plan" class="nx-btn nx-btn-secondary" onclick={() => document.querySelector<HTMLInputElement>('[data-testid="plan-new-title"]')?.focus()}
								><Plus size={14} strokeWidth={1.75} aria-hidden="true" />Añadir tarea</button
							>
						</div>
					</div>
				</div>
			{:else}
				<div class="flex h-6 items-center gap-2.5 border-b border-border pr-2.5 text-[11px] font-medium tracking-[0.02em] text-text-3 {density === 'comfortable' ? 'pl-[54px]' : 'pl-[52px]'}" aria-hidden="true" data-testid="plan-columns">
					<span class="flex-1">Tarea</span>
					{#if density === 'compact'}<span class="w-[112px]">ID</span><span class="w-[100px]">Columna</span><span class="w-[76px]">PR</span>{/if}
					<span class="text-right {density === 'comfortable' ? 'w-[84px]' : 'w-[54px]'}">Estimado</span>
					<span class="text-right {density === 'comfortable' ? 'w-[84px]' : 'w-[50px]'}">Imputado</span>
					<span class={density === 'comfortable' ? 'w-[108px]' : 'w-[102px]'}></span>
				</div>
				<ul data-testid="day-plan">
					{#each view.tasks as task, index (task.id.value)}
						<TaskRow
							{task}
							columns={columnsOf(task)}
							running={timer.running?.taskId === task.id.value}
							selected={selectedId === task.id.value}
							testId="plan-row"
							{density}
							dayLabel={isToday ? 'hoy' : 'ese día'}
							priorityName={priorityName(task, projects)}
							tracked={view.tracked.get(task.id.value) ?? { day: 0, total: 0 }}
							onDropRow={(dragged) => dropInPlan(dragged, index)}
							onMove={(optionId) => act(() => moveWithUndo(task, optionId))}
							onEstimate={(raw) => act(() => setEstimate(task.id.value, raw))}
							onLog={(minutes) => act(() => logMinutes(task.id.value, minutes))}
							onToggleTimer={() => act(() => toggleTaskTimer(task.id.value))}
						>
							{#snippet leading()}{@render completeBox(task)}{/snippet}
							{#snippet trailing()}
								<button
									data-tip="Quitar del plan de este día; la tarea sigue en Pendientes (P)"
									type="button"
									class="nx-icon-btn hover:text-err"
									aria-label="Quitar del plan (P)"
									onclick={() => act(() => unplanTask(task))}
									data-testid="plan-remove"><X size={15} strokeWidth={1.75} /></button
								>
							{/snippet}
						</TaskRow>
					{/each}
				</ul>
			{/if}
			<PlanAdd {date} plannedIds={new Set(view.tasks.map((t) => t.id.value))} onError={(e) => (error = e === null ? null : typeof e === 'string' ? e : errorMessage(e))} />
		</div>
	{/if}

	{#if view !== null}
	<div class="mt-[18px] mb-2 flex items-baseline gap-2">
		<h2 class="text-[12.5px] font-semibold">Pendientes</h2>
		<span class="text-xs text-text-3">{pending.length} abiertas sin planificar</span>
	</div>
	<div class="overflow-hidden rounded-lg border border-border bg-elevated">
		<form class="flex h-9 items-center gap-2 border-b border-border px-3 text-text-3" onsubmit={addTask}>
			<Plus size={14} strokeWidth={1.75} aria-hidden="true" />
			<input
				bind:value={newTitle}
				placeholder="Nueva tarea pendiente… escribe el título y pulsa Enter"
				aria-label="Nueva tarea pendiente"
				class="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none placeholder:text-text-3"
				data-testid="task-new-title"
			/>
			<Kbd keys={['↵']} />
		</form>
		{#if pending.length > 0}
			<ul data-testid="open-tasks">
				{#each pending as task (task.id.value)}
					<TaskRow
						{task}
						columns={columnsOf(task)}
						running={timer.running?.taskId === task.id.value}
						selected={selectedId === task.id.value}
						variant="pending"
						{density}
						priorityName={priorityName(task, projects)}
						testId="task-row"
						onMove={(optionId) => act(() => moveWithUndo(task, optionId))}
						onEstimate={(raw) => act(() => setEstimate(task.id.value, raw))}
						onLog={(minutes) => act(() => logMinutes(task.id.value, minutes))}
						onToggleTimer={() => act(() => toggleTaskTimer(task.id.value))}
					>
						{#snippet leading()}{@render completeBox(task)}{/snippet}
						{#snippet trailing()}
							<button
								type="button"
								class="nx-btn nx-btn-ghost nx-btn-sm"
								data-tip="Planificar para este día (P)"
								onclick={() => act(() => planForDay([task.id.value], date))}
								data-testid="task-plan">+ día <Kbd keys={['P']} /></button
							>
						{/snippet}
					</TaskRow>
				{/each}
			</ul>
		{:else}
			<p class="px-6 py-6 text-center text-xs text-text-3" data-testid="pending-empty">No hay tareas pendientes fuera del plan. Escribe arriba para añadir una.</p>
		{/if}
	</div>
	{/if}

	{#if error !== null}
		<p class="mt-4 rounded-md bg-err-bg px-3 py-2 text-xs text-err" role="alert" data-testid="home-error">{error}</p>
	{/if}

	<div class="flex-1 pb-6"></div>
	<footer class="sticky bottom-0 -mx-7 mt-2 flex h-8 flex-none items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3" data-testid="day-shortcuts">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['J', 'K']} /> moverse</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['↵']} /> detalle</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['Ctrl', '↵']} /> cronómetro</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['X']} /> completar</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['P']} /> planificar / quitar</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['E']} /> estimar</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['I']} /> imputar</span>
	</footer>
</main>

{#snippet completeBox(task: Task)}
	<input
		type="checkbox"
		class="{density === 'comfortable' ? 'size-[18px]' : 'size-4'} cursor-pointer"
		checked={task.isCompleted}
		aria-label="Completada (x)"
		onchange={() => act(() => (task.isCompleted ? reopenTask(task.id.value) : completeTask(task.id.value, task.title.value)))}
		data-testid="task-complete"
	/>
{/snippet}
