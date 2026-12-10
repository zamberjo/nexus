<script lang="ts">
	import { untrack } from 'svelte';
	import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';

	/**
	 * Flujo de trabajo de un Project en Ajustes: a qué columna pasa la tarea al
	 * iniciar su cronómetro y al completarla, y cómo se sube su tiempo.
	 */
	let { config, onSaved }: { config: GitHubProjectConfig; onSaved: () => Promise<void> } = $props();
	let error = $state<string | null>(null);
	let saved = $state(false);

	const ROUNDING = [1, 5, 10, 15, 30, 60];
	const MIN_DELTA = [0, 5, 10, 15, 30];

	/**
	 * Lo elegido en pantalla. Cada cambio guarda todo esto, en orden: si se
	 * cambian dos cosas seguidas, la segunda no parte de un `config` que aún
	 * no se ha releído y no deshace la primera.
	 */
	const fromConfig = (c: GitHubProjectConfig) => ({
		onStart: c.workflow.onStartTimerOptionId,
		onComplete: c.workflow.onCompleteOptionId,
		rounding: c.timeSync.roundingIncrementMinutes,
		minDelta: c.timeSync.minimumDeltaMinutes
	});
	let draft = $state(untrack(() => fromConfig(config)));
	let queue: Promise<void> = Promise.resolve();
	let pending = 0;

	// Si el Project cambia por otro lado (p. ej. GitHub quita una columna) y no hay nada por guardar, se toma lo guardado.
	$effect(() => {
		const latest = fromConfig(config);
		if (pending === 0) untrack(() => (draft = latest));
	});

	function save(change: Partial<typeof draft>) {
		saved = false;
		draft = { ...draft, ...change };
		const values = draft;
		pending++;
		queue = queue.then(async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const result = await app.value.github.projects.configureWorkflow.execute(config.id.value, {
				onStartTimerOptionId: values.onStart,
				onCompleteOptionId: values.onComplete,
				roundingIncrementMinutes: values.rounding,
				minimumDeltaMinutes: values.minDelta
			});
			error = result.isErr() ? errorMessage(result.error) : null;
			pending--;
			await onSaved();
			saved = result.isOk();
		});
	}

	/** Campos single-select del Project (para elegir el de prioridad); se piden a GitHub al abrir Ajustes. */
	let selectFields = $state<readonly { id: string; name: string }[] | null>(null);
	$effect(() => {
		const nodeId = config.project.nodeId;
		const statusId = config.fieldMapping.statusFieldId;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const view = await app.value.github.projects.fields.execute(nodeId);
			if (view.isOk()) selectFields = view.value.fields.singleSelectFields.filter((f) => f.id !== statusId).map((f) => ({ id: f.id, name: f.name }));
		})();
	});

	const LEVEL_NOTE: Record<string, string> = { urgent: 'la más prioritaria', high: 'alta', medium: 'media', low: 'baja' };

	async function setPriorityField(fieldId: string | null) {
		saved = false;
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.github.projects.configurePriority.execute(config.id.value, fieldId);
		error = result.isErr() ? errorMessage(result.error) : null;
		await onSaved();
		saved = result.isOk();
	}

	const select = 'h-7 rounded-md border border-border bg-surface px-1.5 text-[12px] text-text hover:border-border-strong';
	const option = (value: string) => (value === '' ? null : value);
</script>

<div class="mt-3 rounded border border-border p-3" data-testid="project-workflow">
	<p class="flex items-center gap-2 font-semibold text-text-2">
		Flujo de trabajo
		{#if saved}<span class="font-normal text-ok" data-testid="workflow-saved">Guardado</span>{/if}
	</p>
	<div class="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-text-3">
		<label for="wf-start-{config.id.value}">Al iniciar el cronómetro, pasar a</label>
		<select
			id="wf-start-{config.id.value}"
			class={select}
			value={draft.onStart ?? ''}
			onchange={(e) => save({ onStart: option(e.currentTarget.value) })}
			data-testid="wf-on-start"
		>
			<option value="">No mover</option>
			{#each config.columns as column (column.optionId)}<option value={column.optionId}>{column.name}</option>{/each}
		</select>
		<label for="wf-complete-{config.id.value}">Al completar, pasar a</label>
		<select
			id="wf-complete-{config.id.value}"
			class={select}
			value={draft.onComplete ?? ''}
			onchange={(e) => save({ onComplete: option(e.currentTarget.value) })}
			data-testid="wf-on-complete"
		>
			<option value="">No mover</option>
			{#each config.columns as column (column.optionId)}<option value={column.optionId}>{column.name}</option>{/each}
		</select>
		<label for="wf-priority-{config.id.value}">Prioridad de las issues desde</label>
		<span class="flex flex-wrap items-center gap-2">
			<select
				id="wf-priority-{config.id.value}"
				class={select}
				value={config.priority.fieldId ?? ''}
				onchange={(e) => setPriorityField(option(e.currentTarget.value))}
				data-testid="wf-priority-field"
			>
				<option value="">No usar (prioridad solo en Nexus)</option>
				{#each selectFields ?? [] as f (f.id)}<option value={f.id}>{f.name}</option>{/each}
				{#if selectFields === null && config.priority.fieldId !== null}<option value={config.priority.fieldId}>campo actual</option>{/if}
			</select>
			{#each config.priority.options as o (o.optionId)}
				<span class="rounded-full border border-border px-2 py-0.5 text-[11.5px] text-text-2" data-tip="{o.name}: {LEVEL_NOTE[o.level]} (por su orden en GitHub)" data-testid="wf-priority-option"
					>{o.name}</span
				>
			{/each}
		</span>
		{#if config.fieldMapping.timeSpentFieldId !== null}
			<label for="wf-rounding-{config.id.value}">Tiempo en GitHub: redondear a</label>
			<span class="flex flex-wrap items-center gap-2">
				<select
					id="wf-rounding-{config.id.value}"
					class={select}
					value={String(draft.rounding)}
					onchange={(e) => save({ rounding: Number(e.currentTarget.value) })}
					data-testid="wf-rounding"
				>
					{#each ROUNDING as m (m)}<option value={String(m)}>{m} min</option>{/each}
				</select>
				<label for="wf-delta-{config.id.value}">y no subir cambios de menos de</label>
				<select
					id="wf-delta-{config.id.value}"
					class={select}
					value={String(draft.minDelta)}
					onchange={(e) => save({ minDelta: Number(e.currentTarget.value) })}
					data-testid="wf-min-delta"
				>
					{#each MIN_DELTA as m (m)}<option value={String(m)}>{m === 0 ? 'nada (subir siempre)' : `${m} min`}</option>{/each}
				</select>
			</span>
		{/if}
	</div>
	<p class="mt-2 text-[11.5px] text-text-3">
		Planificar una tarea no la mueve. Los cambios de columna y el tiempo se suben al pausar, al completar y al cerrar la app (nunca con el cronómetro en
		marcha), y en cada sincronización si quedó algo pendiente.
	</p>
	{#if error !== null}<p class="mt-2 text-err" role="alert" data-testid="workflow-error">{error}</p>{/if}
</div>
