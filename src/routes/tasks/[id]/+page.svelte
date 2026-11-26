<script lang="ts">
	import { page } from '$app/state';
	import { ValidationError, type AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { TaskTime } from '#core/application/timetracking/time-blocks';
	import type { PullRequestState } from '#core/domain/task/linked-pull-request';
	import { nexus } from '../../../ui/nexus';
	import { errorMessage } from '../../../ui/error-message';
	import { dataVersion } from '../../../ui/data-version.svelte';
	import { timer } from '../../../ui/timer.svelte';
	import { formatMinutes, formatTime, fromLocalInput, toLocalInput } from '../../../ui/format';
	import {
		adjustBlock,
		completeTask,
		deleteBlock,
		logBlock,
		planForDay,
		reopenTask,
		setEstimate,
		toggleTaskTimer
	} from '../../../ui/task-actions';

	// Detalle de una tarea: sus datos de GitHub y sus bloques de tiempo, que aquí se corrigen.
	const taskId = $derived(page.params.id ?? '');
	let task = $state<Task | null>(null);
	let time = $state<TaskTime | null>(null);
	let error = $state<string | null>(null);
	let notFound = $state(false);
	/** Bloque en edición, con los valores del formulario. */
	let editing = $state<{ id: string; start: string; end: string; note: string } | null>(null);
	let newBlock = $state({ start: '', end: '', note: '' });

	const PR_STATE_LABEL: Record<PullRequestState, string> = {
		draft: 'borrador',
		open: 'abierta',
		in_review: 'en revisión',
		merged: 'fusionada',
		closed: 'cerrada'
	};

	async function load(id: string) {
		const app = await nexus();
		if (app.isErr()) return;
		const found = await app.value.tasks.get.execute(id);
		if (found.isErr()) {
			notFound = found.error.kind === 'NotFoundError';
			error = notFound ? null : errorMessage(found.error);
			task = null;
			return;
		}
		task = found.value;
		const entries = await app.value.timer.entries.execute(id);
		if (entries.isOk()) time = entries.value;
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

	/** Pasa las horas del formulario a epoch ms, o devuelve el error de validación. */
	function range(start: string, end: string): { start: number; end: number } | AppError {
		const from = fromLocalInput(start);
		const to = fromLocalInput(end);
		if (from === null || to === null) return new ValidationError('timeEntry', 'indica inicio y fin');
		return { start: from, end: to };
	}

	async function saveEdit(event: SubmitEvent) {
		event.preventDefault();
		if (editing === null) return;
		const { id, note } = editing;
		const r = range(editing.start, editing.end);
		if ('kind' in r) return act(async () => r);
		if (await act(() => adjustBlock(id, r.start, r.end, note))) editing = null;
	}

	async function addBlock(event: SubmitEvent) {
		event.preventDefault();
		const r = range(newBlock.start, newBlock.end);
		if ('kind' in r) return act(async () => r);
		if (await act(() => logBlock(taskId, r.start, r.end, newBlock.note.trim() === '' ? null : newBlock.note))) {
			newBlock = { start: '', end: '', note: '' };
		}
	}

	const issueUrl = (t: Task) =>
		t.github === null ? null : `https://github.com/${t.github.issue.repository.slug}/issues/${t.github.issue.number.value}`;
</script>

<main class="mx-auto max-w-3xl px-6 py-8 text-xs">
	{#if notFound}
		<p class="text-neutral-500" data-testid="detail-not-found">Esta tarea no existe o se ha quitado de Nexus.</p>
	{:else if task !== null}
		{@const t = task}
		{@const running = timer.running?.taskId === t.id.value}
		<h1 class="text-xl font-semibold {t.isCompleted ? 'text-neutral-500 line-through' : 'text-neutral-100'}" data-testid="detail-title">
			{t.title.value}
		</h1>
		<p class="mt-2 flex flex-wrap items-center gap-3 text-neutral-500">
			{#if issueUrl(t) !== null}
				<a href={issueUrl(t)} target="_blank" rel="noreferrer" class="hover:underline" data-testid="detail-issue">{t.github?.issue.toString()}</a>
			{:else}
				<span data-testid="detail-issue">tarea local</span>
			{/if}
			{#if t.kanbanColumn !== null}<span data-testid="detail-column">{t.kanbanColumn.name}</span>{/if}
			{#each t.linkedPullRequests as pr (pr.nodeId)}
				<a href={pr.url} target="_blank" rel="noreferrer" class={pr.isActive ? 'text-sky-400' : 'text-neutral-600'} data-testid="detail-pr"
					>PR #{pr.ref.number.value} {PR_STATE_LABEL[pr.state]}</a
				>
			{/each}
		</p>

		<div class="mt-6 flex flex-wrap items-center gap-4">
			<button
				type="button"
				class="rounded border px-3 py-1 {running ? 'border-emerald-700 text-emerald-400' : 'border-neutral-700 hover:border-neutral-500'}"
				onclick={() => act(() => toggleTaskTimer(t.id.value))}
				data-testid="detail-timer">{running ? '■ parar cronómetro' : '▶ iniciar cronómetro'}</button
			>
			<button
				type="button"
				class="rounded border border-neutral-700 px-3 py-1 hover:border-neutral-500"
				onclick={() => act(() => (t.isCompleted ? reopenTask(t.id.value) : completeTask(t.id.value)))}
				data-testid="detail-complete">{t.isCompleted ? 'reabrir' : 'completar'}</button
			>
			<button type="button" class="text-neutral-500 hover:text-neutral-200" onclick={() => act(() => planForDay([t.id.value], null))} data-testid="detail-plan"
				>planificar para hoy</button
			>
			<label class="flex items-center gap-1 text-neutral-500">
				estimación
				{#key t.estimate?.minutes}
					<input
						type="number"
						min="0"
						autocomplete="off"
						class="w-16 rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 text-neutral-200"
						value={t.estimate?.minutes ?? ''}
						onchange={(e) => act(() => setEstimate(t.id.value, e.currentTarget.value))}
						data-testid="detail-estimate"
					/>
				{/key}
				min
			</label>
		</div>

		<section class="mt-8">
			<h2 class="flex items-baseline gap-3 text-sm font-semibold text-neutral-100">
				Tiempo
				<span class="text-xs font-normal text-neutral-400" data-testid="detail-tracked">{formatMinutes(time?.trackedMinutes ?? 0)}</span>
			</h2>
			<ul class="mt-3 space-y-1">
				{#each time?.entries ?? [] as entry (entry.id.value)}
					<li class="flex flex-wrap items-center gap-3 text-neutral-400" data-testid="time-entry">
						{#if editing?.id === entry.id.value}
							<form class="flex flex-wrap items-center gap-2" onsubmit={saveEdit}>
								<input type="datetime-local" class="rounded border border-neutral-800 bg-neutral-900 px-1 text-neutral-200" bind:value={editing.start} data-testid="entry-start" />
								<input type="datetime-local" class="rounded border border-neutral-800 bg-neutral-900 px-1 text-neutral-200" bind:value={editing.end} data-testid="entry-end" />
								<input placeholder="nota" class="rounded border border-neutral-800 bg-neutral-900 px-1 text-neutral-200" bind:value={editing.note} data-testid="entry-note" />
								<button type="submit" class="text-emerald-400" data-testid="entry-save">guardar</button>
								<button type="button" class="text-neutral-500" onclick={() => (editing = null)}>cancelar</button>
							</form>
						{:else}
							<span class="w-40 tabular-nums" data-testid="entry-range"
								>{new Date(entry.startedAt.epochMs).toLocaleDateString('es-ES')} {formatTime(entry.startedAt.epochMs)}–{entry.endedAt === null
									? 'en marcha'
									: formatTime(entry.endedAt.epochMs)}</span
							>
							<span class="w-16 text-neutral-200" data-testid="entry-duration"
								>{entry.range === null ? '' : formatMinutes(entry.range.durationMs / 60_000)}</span
							>
							<span class="flex-1 truncate text-neutral-500">{entry.note ?? ''}</span>
							{#if entry.endedAt !== null}
								<button
									type="button"
									class="text-neutral-500 hover:text-neutral-200"
									onclick={() =>
										(editing = {
											id: entry.id.value,
											start: toLocalInput(entry.startedAt.epochMs),
											end: toLocalInput(entry.endedAt!.epochMs),
											note: entry.note ?? ''
										})}
									data-testid="entry-edit">corregir</button
								>
								<button type="button" class="text-neutral-600 hover:text-red-400" onclick={() => act(() => deleteBlock(entry.id.value))} data-testid="entry-delete"
									>borrar</button
								>
							{/if}
						{/if}
					</li>
				{:else}
					<li class="text-neutral-600" data-testid="entries-empty">Sin tiempo imputado.</li>
				{/each}
			</ul>

			<form class="mt-4 flex flex-wrap items-center gap-2 text-neutral-500" onsubmit={addBlock}>
				añadir bloque
				<input type="datetime-local" class="rounded border border-neutral-800 bg-neutral-900 px-1 text-neutral-200" bind:value={newBlock.start} data-testid="entry-new-start" />
				<input type="datetime-local" class="rounded border border-neutral-800 bg-neutral-900 px-1 text-neutral-200" bind:value={newBlock.end} data-testid="entry-new-end" />
				<input placeholder="nota" class="rounded border border-neutral-800 bg-neutral-900 px-1 text-neutral-200" bind:value={newBlock.note} data-testid="entry-new-note" />
				<button type="submit" class="rounded border border-neutral-700 px-2 py-0.5 hover:border-neutral-500" data-testid="entry-new-add">añadir</button>
			</form>
		</section>
	{/if}

	{#if error !== null}
		<p class="mt-4 text-red-400" role="alert" data-testid="detail-error">{error}</p>
	{/if}
</main>
