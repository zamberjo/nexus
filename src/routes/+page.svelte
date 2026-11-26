<script lang="ts">
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { PullRequestState } from '#core/domain/task/linked-pull-request';
	import type { Nexus } from '#infrastructure/di/container';
	import { nexus } from '../ui/nexus';
	import { errorMessage } from '../ui/error-message';
	import { syncAllProjects, syncStatus } from '../ui/sync-status.svelte';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';

	const PR_STATE_LABEL: Record<PullRequestState, string> = {
		draft: 'borrador',
		open: 'abierta',
		in_review: 'en revisión',
		merged: 'fusionada',
		closed: 'cerrada'
	};

	// Placeholder: comprueba que la webview llega a SQLite a través del core.
	// La UI keyboard-first (Command Palette, Hoy, Kanban) llega en el Hito 4.
	let status = $state('abriendo la base de datos…');
	let openTasks = $state<readonly Task[]>([]);
	let runningTaskId = $state<string | null>(null);
	/** Minutos escritos en el campo "imputar" de cada tarea. */
	let minutes = $state<Record<string, string>>({});
	let error = $state<string | null>(null);
	/** Columnas de cada Project configurado, por id de configuración. */
	let columnsByConfig = $state<Record<string, readonly KanbanColumn[]>>({});

	async function refresh(app: Nexus) {
		const view = await app.planning.dayView.execute(null);
		view.match({
			ok: (v) => {
				status = `hoy ${v.date.iso} · ${v.tasks.length} tareas · ${v.usage.capacity.format()} de capacidad`;
				runningTaskId = v.runningEntry?.taskId.value ?? null;
			},
			err: (e) => {
				status = e.message;
			}
		});
		(await app.github.projects.configured.execute()).match({
			ok: (configs) => {
				columnsByConfig = Object.fromEntries(configs.map((c) => [c.id.value, c.columns]));
			},
			err: (e) => {
				status = e.message;
			}
		});
		// Provisional hasta la vista Hoy del Hito 4: deja ver lo que trae la sincronización.
		(await app.tasks.search.execute('is:open')).match({
			ok: (tasks) => {
				openTasks = tasks;
			},
			err: (e) => {
				status = e.message;
			}
		});
	}

	/** Ejecuta `action` y vuelve a leer las tareas, o muestra el error. */
	async function run(action: (app: Nexus) => Promise<AppError | null>) {
		error = null;
		const app = await nexus();
		if (app.isErr()) {
			error = errorMessage(app.error);
			return;
		}
		const failure = await action(app.value);
		if (failure !== null) error = errorMessage(failure);
		await refresh(app.value);
	}

	const logTime = (task: Task) =>
		run(async (app) => {
			const value = Number(minutes[task.id.value] ?? '');
			const end = Date.now();
			const logged = await app.timer.logManual.execute({
				taskId: task.id.value,
				startedAtEpochMs: end - value * 60_000,
				endedAtEpochMs: end,
				note: null
			});
			if (logged.isErr()) return logged.error;
			minutes = { ...minutes, [task.id.value]: '' };
			return null;
		});

	/** Cambio local que hay que subir: se guarda y se sincroniza ya, sin esperar al siguiente turno. */
	async function changeAndSync(action: (app: Nexus) => Promise<AppError | null>) {
		await run(action);
		if (error === null) void syncAllProjects();
	}

	const moveTo = (task: Task, optionId: string) =>
		changeAndSync(async (app) => {
			const moved = await app.tasks.moveToColumn.execute({ taskId: task.id.value, optionId });
			return moved.isErr() ? moved.error : null;
		});

	const estimate = (task: Task, raw: string) =>
		changeAndSync(async (app) => {
			const estimateMinutes = raw.trim() === '' ? null : Number(raw);
			const edited = await app.tasks.edit.execute({ taskId: task.id.value, estimateMinutes });
			return edited.isErr() ? edited.error : null;
		});

	const toggleTimer = (task: Task) =>
		run(async (app) => {
			const result =
				runningTaskId === task.id.value
					? await app.timer.stop.execute()
					: await app.timer.start.execute({ taskId: task.id.value, note: null });
			return result.isErr() ? result.error : null;
		});

	// Al montar y tras cada sincronización (automática o manual) se releen las tareas.
	$effect(() => {
		void syncStatus.revision;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) {
				status = `sin base de datos: ${app.error.message}`;
				return;
			}
			await refresh(app.value);
		})();
	});

	const syncLabel = $derived(
		syncStatus.running
			? 'sincronizando con GitHub…'
			: syncStatus.lastRunAt === null
				? ''
				: `sincronizado a las ${new Date(syncStatus.lastRunAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`
	);
</script>

<main class="grid min-h-screen place-items-center bg-neutral-950 font-mono text-neutral-300">
	<div class="text-center">
		<h1 class="text-3xl font-semibold tracking-tight text-neutral-100">nexus</h1>
		<p class="mt-2 text-sm text-neutral-500">issues · pull requests · tiempo real</p>
		<p class="mt-6 text-xs text-neutral-400" data-testid="db-status">{status}</p>
		{#if syncLabel !== ''}
			<p class="mt-1 text-xs text-neutral-600" data-testid="sync-status">{syncLabel}</p>
		{/if}
		{#if syncStatus.problem !== null}
			<p class="mt-1 text-xs text-amber-400/90" data-testid="sync-problem">{syncStatus.problem}</p>
		{/if}
		{#if openTasks.length > 0}
			<ul class="mx-auto mt-8 w-[44rem] max-w-full space-y-1 text-left text-xs" data-testid="open-tasks">
				{#each openTasks as task (task.id.value)}
					{@const columns = task.github?.projectConfigId ? (columnsByConfig[task.github.projectConfigId] ?? []) : []}
					<li class="flex items-center gap-3 text-neutral-400" data-testid="task-row">
						<span class="w-28 shrink-0 truncate text-neutral-600" data-testid="task-issue">{task.github?.issue.toString() ?? 'local'}</span>
						<span class="flex-1 truncate text-neutral-200" data-testid="task-title">{task.title.value}</span>
						{#each task.linkedPullRequests as pr (pr.nodeId)}
							<a
								href={pr.url}
								target="_blank"
								rel="noreferrer"
								class="shrink-0 rounded border border-neutral-800 px-1 {pr.isActive ? 'text-sky-400' : 'text-neutral-600'}"
								data-testid="task-pr">#{pr.ref.number.value} {PR_STATE_LABEL[pr.state]}</a
							>
						{/each}
						{#if columns.length > 0}
							<select
								class="shrink-0 rounded border border-neutral-800 bg-neutral-900 px-1 py-0.5 text-neutral-400"
								value={task.kanbanColumn?.optionId ?? ''}
								onchange={(e) => moveTo(task, e.currentTarget.value)}
								data-testid="task-column-select"
							>
								{#each columns as column (column.optionId)}
									<option value={column.optionId}>{column.name}</option>
								{/each}
							</select>
						{/if}
						<span class="hidden" data-testid="task-column">{task.kanbanColumn?.name ?? ''}</span>
						<!-- Se recrea al cambiar la estimación: WebKit restaura lo tecleado al recargar y taparía el valor sincronizado. -->
						{#key task.estimate?.minutes}
							<input
								type="number"
								min="0"
								placeholder="est."
								title="estimación en minutos"
								autocomplete="off"
								class="w-14 shrink-0 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-neutral-200"
								value={task.estimate?.minutes ?? ''}
								onchange={(e) => estimate(task, e.currentTarget.value)}
								data-testid="task-estimate"
							/>
						{/key}
						<input
							type="number"
							min="1"
							placeholder="min"
							class="w-14 shrink-0 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-neutral-200"
							bind:value={minutes[task.id.value]}
							data-testid="task-log-minutes"
						/>
						<button type="button" class="shrink-0 text-neutral-500 hover:text-neutral-200" onclick={() => logTime(task)} data-testid="task-log"
							>imputar</button
						>
						<button
							type="button"
							class="w-16 shrink-0 text-left hover:text-neutral-100 {runningTaskId === task.id.value ? 'text-emerald-400' : 'text-neutral-500'}"
							onclick={() => toggleTimer(task)}
							data-testid={runningTaskId === task.id.value ? 'task-timer-stop' : 'task-timer-start'}
							>{runningTaskId === task.id.value ? '■ parar' : '▶ iniciar'}</button
						>
					</li>
				{/each}
			</ul>
		{/if}
		{#if error !== null}
			<p class="mt-4 text-xs text-red-400" role="alert" data-testid="home-error">{error}</p>
		{/if}
		<p class="mt-8 text-xs"><a href="/settings" class="text-neutral-500 hover:text-neutral-200" data-testid="nav-settings">ajustes</a></p>
		<p class="mt-4 text-xs text-neutral-600"><kbd class="rounded border border-neutral-700 px-1.5 py-0.5">Ctrl</kbd> + <kbd class="rounded border border-neutral-700 px-1.5 py-0.5">K</kbd> — próximamente</p>
	</div>
</main>
