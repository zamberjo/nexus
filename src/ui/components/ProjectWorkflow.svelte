<script lang="ts">
	import { untrack } from 'svelte';
	import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { t } from '../i18n';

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

	const LEVEL_NOTE: Record<string, string> = {
		urgent: t('settings.workflow.levels.urgent'),
		high: t('settings.workflow.levels.high'),
		medium: t('settings.workflow.levels.medium'),
		low: t('settings.workflow.levels.low')
	};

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
		{t('settings.workflow.title')}
		{#if saved}<span class="font-normal text-ok" data-testid="workflow-saved">{t('settings.saved')}</span>{/if}
	</p>
	<div class="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-text-3">
		<label for="wf-start-{config.id.value}">{t('settings.workflow.onStart')}</label>
		<select
			id="wf-start-{config.id.value}"
			class={select}
			value={draft.onStart ?? ''}
			onchange={(e) => save({ onStart: option(e.currentTarget.value) })}
			data-testid="wf-on-start"
		>
			<option value="">{t('settings.workflow.doNotMove')}</option>
			{#each config.columns as column (column.optionId)}<option value={column.optionId}>{column.name}</option>{/each}
		</select>
		<label for="wf-complete-{config.id.value}">{t('settings.workflow.onComplete')}</label>
		<select
			id="wf-complete-{config.id.value}"
			class={select}
			value={draft.onComplete ?? ''}
			onchange={(e) => save({ onComplete: option(e.currentTarget.value) })}
			data-testid="wf-on-complete"
		>
			<option value="">{t('settings.workflow.doNotMove')}</option>
			{#each config.columns as column (column.optionId)}<option value={column.optionId}>{column.name}</option>{/each}
		</select>
		<label for="wf-priority-{config.id.value}">{t('settings.workflow.priorityFrom')}</label>
		<span class="flex flex-wrap items-center gap-2">
			<select
				id="wf-priority-{config.id.value}"
				class={select}
				value={config.priority.fieldId ?? ''}
				onchange={(e) => setPriorityField(option(e.currentTarget.value))}
				data-testid="wf-priority-field"
			>
				<option value="">{t('settings.workflow.noPriorityField')}</option>
				{#each selectFields ?? [] as f (f.id)}<option value={f.id}>{f.name}</option>{/each}
				{#if selectFields === null && config.priority.fieldId !== null}<option value={config.priority.fieldId}>{t('settings.workflow.currentField')}</option>{/if}
			</select>
			{#each config.priority.options as o (o.optionId)}
				<span class="rounded-full border border-border px-2 py-0.5 text-[11.5px] text-text-2" data-tip={t('settings.workflow.priorityOptionTip', { name: o.name, level: LEVEL_NOTE[o.level] ?? '' })} data-testid="wf-priority-option"
					>{o.name}</span
				>
			{/each}
		</span>
		{#if config.fieldMapping.timeSpentFieldId !== null}
			<label for="wf-rounding-{config.id.value}">{t('settings.workflow.rounding')}</label>
			<span class="flex flex-wrap items-center gap-2">
				<select
					id="wf-rounding-{config.id.value}"
					class={select}
					value={String(draft.rounding)}
					onchange={(e) => save({ rounding: Number(e.currentTarget.value) })}
					data-testid="wf-rounding"
				>
					{#each ROUNDING as m (m)}<option value={String(m)}>{t('settings.workflow.minutes', { count: m })}</option>{/each}
				</select>
				<label for="wf-delta-{config.id.value}">{t('settings.workflow.minDelta')}</label>
				<select
					id="wf-delta-{config.id.value}"
					class={select}
					value={String(draft.minDelta)}
					onchange={(e) => save({ minDelta: Number(e.currentTarget.value) })}
					data-testid="wf-min-delta"
				>
					{#each MIN_DELTA as m (m)}<option value={String(m)}>{m === 0 ? t('settings.workflow.alwaysPush') : t('settings.workflow.minutes', { count: m })}</option>{/each}
				</select>
			</span>
		{/if}
	</div>
	<p class="mt-2 text-[11.5px] text-text-3">
		{t('settings.workflow.help')}
	</p>
	{#if error !== null}<p class="mt-2 text-err" role="alert" data-testid="workflow-error">{error}</p>{/if}
</div>
