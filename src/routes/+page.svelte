<script lang="ts">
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
	import { formatLongDate, formatMinutes, shiftDate } from '../ui/format';
	import {
		changeCapacity,
		completeTask,
		createTask,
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

	// Vista Hoy: el plan del día con su capacidad, la propuesta automática y lo pendiente.
	let date = $state<string | null>(null);
	let view = $state<DayView | null>(null);
	let openTasks = $state<readonly Task[]>([]);
	let columnsByConfig = $state<Record<string, readonly KanbanColumn[]>>({});
	let proposal = $state<{
		toSchedule: readonly Task[];
		skipped: readonly { task: Task; reason: AutoScheduleSkipReason }[];
		remainingAfter: string;
	} | null>(null);
	let status = $state('abriendo la base de datos…');
	let error = $state<string | null>(null);
	let newTitle = $state('');
	let selectedId = $state<string | null>(null);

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

	const SHORTCUTS: Record<string, () => void> = {
		j: () => move(1),
		arrowdown: () => move(1),
		k: () => move(-1),
		arrowup: () => move(-1),
		enter: () => withSelected((t) => void act(() => toggleTaskTimer(t.id.value))),
		x: () => withSelected((t) => void act(() => (t.isCompleted ? reopenTask(t.id.value) : completeTask(t.id.value)))),
		p: () => withSelected((t) => void act(() => (planIds.has(t.id.value) ? unplan(t.id.value, date) : planForDay([t.id.value], date)))),
		'alt+arrowup': () => reorderSelected(-1),
		'alt+arrowdown': () => reorderSelected(1)
	};

	function onKeydown(event: KeyboardEvent) {
		// Con la paleta abierta, las teclas son suyas.
		if (document.querySelector('[data-testid="palette"]') !== null) return;
		// Enter sobre un enlace o botón con foco hace lo suyo.
		if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.closest('a, button') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<main class="mx-auto max-w-5xl px-6 py-8 text-xs">
	<div class="flex items-baseline gap-4">
		<h1 class="text-xl font-semibold capitalize text-neutral-100" data-testid="day-title">
			{view === null ? '' : formatLongDate(view.date.iso)}
		</h1>
		<span class="flex gap-2 text-neutral-500">
			<button type="button" class="hover:text-neutral-200" onclick={() => (date = shiftDate(view?.date.iso ?? '', -1))} data-testid="day-prev"
				>‹ anterior</button
			>
			{#if !isToday}
				<button type="button" class="hover:text-neutral-200" onclick={() => (date = null)} data-testid="day-today">hoy</button>
			{/if}
			<button type="button" class="hover:text-neutral-200" onclick={() => (date = shiftDate(view?.date.iso ?? '', 1))} data-testid="day-next"
				>siguiente ›</button
			>
		</span>
	</div>
	<p class="mt-1 text-neutral-600" data-testid="db-status">{status}</p>

	{#if view !== null}
		{@const usage = view.usage}
		{@const ratio = usage.capacity.minutes === 0 ? 1 : Math.min(1, usage.planned.minutes / usage.capacity.minutes)}
		<section class="mt-6" data-testid="capacity">
			<div class="h-2 w-full overflow-hidden rounded bg-neutral-900">
				<div
					class="h-full {usage.isOverloaded ? 'bg-red-500' : 'bg-emerald-500'}"
					style="width: {Math.round(ratio * 100)}%"
					data-testid="capacity-bar"
				></div>
			</div>
			<p class="mt-2 flex flex-wrap items-center gap-x-3 text-neutral-400">
				<span data-testid="capacity-text"
					>{usage.planned.format()} planificadas de {usage.capacity.format()}{usage.isOverloaded
						? ` · ${usage.overload.format()} de más`
						: ` · quedan ${usage.remaining.format()}`}{usage.unestimatedCount > 0 ? ` · ${usage.unestimatedCount} sin estimar` : ''}</span
				>
				<label class="flex items-center gap-1 text-neutral-600">
					capacidad
					{#key usage.capacity.minutes}
						<input
							type="number"
							min="0"
							max="24"
							step="0.5"
							class="w-14 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-neutral-200"
							value={usage.capacity.minutes / 60}
							onchange={(e) => {
								// Vacío no es "0 h": es que el usuario aún está escribiendo o lo ha borrado sin querer.
								const raw = e.currentTarget.value.trim();
								if (raw !== '') void act(() => changeCapacity(Math.round(Number(raw) * 60), date));
							}}
							data-testid="capacity-input"
						/>
					{/key}
					h
				</label>
			</p>
		</section>

		<section class="mt-8">
			<div class="flex items-baseline gap-4">
				<h2 class="text-sm font-semibold text-neutral-100">Plan</h2>
				<button type="button" class="text-neutral-500 hover:text-neutral-200" onclick={propose} data-testid="plan-propose">proponer plan</button>
			</div>

			{#if proposal !== null}
				<div class="mt-3 rounded border border-neutral-800 p-3" data-testid="plan-proposal">
					{#if proposal.toSchedule.length === 0}
						<p class="text-neutral-500">No hay tareas estimadas que quepan en lo que queda del día.</p>
					{:else}
						<p class="text-neutral-500">Propuesta (quedarían {proposal.remainingAfter} libres):</p>
						<ul class="mt-2 space-y-0.5">
							{#each proposal.toSchedule as task (task.id.value)}
								<li class="text-neutral-200" data-testid="proposal-item">
									{task.title.value} <span class="text-neutral-600">{formatMinutes(task.estimate?.minutes ?? 0)}</span>
								</li>
							{/each}
						</ul>
					{/if}
					{#if proposal.skipped.length > 0}
						<ul class="mt-2 space-y-0.5 text-neutral-600">
							{#each proposal.skipped as skipped (skipped.task.id.value)}
								<li data-testid="proposal-skipped">{skipped.task.title.value} · {SKIP_REASON[skipped.reason]}</li>
							{/each}
						</ul>
					{/if}
					<div class="mt-3 flex gap-3">
						{#if proposal.toSchedule.length > 0}
							<button
								type="button"
								class="rounded bg-neutral-100 px-3 py-1 font-semibold text-neutral-900"
								onclick={acceptProposal}
								data-testid="plan-accept">aceptar</button
							>
						{/if}
						<button type="button" class="text-neutral-500 hover:text-neutral-200" onclick={() => (proposal = null)} data-testid="plan-discard"
							>descartar</button
						>
					</div>
				</div>
			{/if}

			{#if view.tasks.length === 0}
				<p class="mt-3 text-neutral-600" data-testid="plan-empty">Nada planificado. Propón un plan o añade tareas desde Pendientes.</p>
			{:else}
				<ul class="mt-3 space-y-0.5" data-testid="day-plan">
					{#each view.tasks as task, index (task.id.value)}
						<TaskRow
							{task}
							columns={columnsOf(task)}
							running={timer.running?.taskId === task.id.value}
							selected={selectedId === task.id.value}
							testId="plan-row"
							onMove={(optionId) => act(() => moveTask(task.id.value, optionId))}
							onEstimate={(raw) => act(() => setEstimate(task.id.value, raw))}
							onLog={(minutes) => act(() => logMinutes(task.id.value, minutes))}
							onToggleTimer={() => act(() => toggleTaskTimer(task.id.value))}
						>
							{#snippet actions()}
								<input
									type="checkbox"
									checked={task.isCompleted}
									title="completada (x)"
									onchange={() => act(() => (task.isCompleted ? reopenTask(task.id.value) : completeTask(task.id.value)))}
									data-testid="task-complete"
								/>
								<span class="flex shrink-0 flex-col leading-none text-neutral-600">
									<button type="button" class="hover:text-neutral-200 disabled:opacity-30" disabled={index === 0} onclick={() => act(() => reorder(task.id.value, index - 1, date))} data-testid="plan-up">▲</button>
									<button
										type="button"
										class="hover:text-neutral-200 disabled:opacity-30"
										disabled={index === view!.tasks.length - 1}
										onclick={() => act(() => reorder(task.id.value, index + 1, date))}
										data-testid="plan-down">▼</button
									>
								</span>
								<button
									type="button"
									class="shrink-0 text-neutral-700 hover:text-red-400"
									title="quitar del día (p)"
									onclick={() => act(() => unplan(task.id.value, date))}
									data-testid="plan-remove">✕</button
								>
							{/snippet}
						</TaskRow>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	<section class="mt-10">
		<h2 class="text-sm font-semibold text-neutral-100">Pendientes</h2>
		<form class="mt-3 flex gap-2" onsubmit={addTask}>
			<input
				bind:value={newTitle}
				placeholder="Nueva tarea local…"
				class="flex-1 rounded border border-neutral-800 bg-neutral-900 px-2 py-1 text-neutral-100 outline-none focus:border-neutral-600"
				data-testid="task-new-title"
			/>
			<button type="submit" class="rounded border border-neutral-700 px-3 py-1 hover:border-neutral-500" data-testid="task-new-add">añadir</button>
		</form>
		{#if pending.length > 0}
			<ul class="mt-3 space-y-0.5" data-testid="open-tasks">
				{#each pending as task (task.id.value)}
					<TaskRow
						{task}
						columns={columnsOf(task)}
						running={timer.running?.taskId === task.id.value}
						selected={selectedId === task.id.value}
						testId="task-row"
						onMove={(optionId) => act(() => moveTask(task.id.value, optionId))}
						onEstimate={(raw) => act(() => setEstimate(task.id.value, raw))}
						onLog={(minutes) => act(() => logMinutes(task.id.value, minutes))}
						onToggleTimer={() => act(() => toggleTaskTimer(task.id.value))}
					>
						{#snippet actions()}
							<button
								type="button"
								class="shrink-0 text-neutral-500 hover:text-emerald-400"
								title="planificar para este día (p)"
								onclick={() => act(() => planForDay([task.id.value], date))}
								data-testid="task-plan">+ día</button
							>
						{/snippet}
					</TaskRow>
				{/each}
			</ul>
		{:else}
			<p class="mt-3 text-neutral-600" data-testid="pending-empty">No hay tareas pendientes fuera del plan.</p>
		{/if}
	</section>

	{#if error !== null}
		<p class="mt-4 text-red-400" role="alert" data-testid="home-error">{error}</p>
	{/if}

	<p class="mt-10 text-neutral-700">
		j/k moverse · Enter cronómetro · x completar · p planificar · Alt+↑/↓ reordenar · Ctrl+K paleta · Ctrl+. pausar/reanudar
	</p>
</main>
