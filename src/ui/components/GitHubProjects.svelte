<script lang="ts">
	import { onMount } from 'svelte';
	import type { AppError } from '#core/shared/errors';
	import type { GitHubProjectConfig } from '#core/domain/project/github-project-config';
	import type { TimeFieldUnit } from '#core/domain/timetracking/time-sync-policy';
	import type { GitHubProjectListing } from '#core/application/ports/github';
	import type { ProjectFieldsView } from '#core/application/github/github-projects';
	import type { Nexus } from '#infrastructure/di/container';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import ProjectImportFilter from './ProjectImportFilter.svelte';
	import ProjectWorkflow from './ProjectWorkflow.svelte';
	import { notifyDataChanged } from '../data-version.svelte';
	import { syncAllProjects, withSyncLock } from '../sync-status.svelte';
	import { columnTone } from '../tones';

	// Projects que Nexus sigue y formulario para añadir otro con su mapeo de Custom Fields.
	let configured = $state<readonly GitHubProjectConfig[] | null>(null);
	let available = $state<GitHubProjectListing | null>(null);
	let selected = $state('');
	let projectUrl = $state('');
	let view = $state<ProjectFieldsView | null>(null);
	let statusFieldId = $state('');
	let estimateFieldId = $state('');
	let timeSpentFieldId = $state('');
	let timeFieldUnit = $state<TimeFieldUnit>('hours');
	let onlyAssignedToMe = $state(true);
	let excludedColumnOptionIds = $state<string[]>([]);
	/** Project cuyo filtro se está editando, con los valores en edición. */
	let editing = $state<{ configId: string; onlyAssignedToMe: boolean; excludedColumnOptionIds: string[] } | null>(null);

	/** Resultado de la última sincronización de cada Project en esta sesión. */
	let syncResults = $state<Record<string, string>>({});

	const DONE_LIKE = /^(done|closed|cancel+ed|hecho|terminad[ao]|cerrad[ao]|cancelad[ao])$/i;

	/** Opciones del campo Status elegido; por defecto se excluyen las que parecen "terminado". */
	const statusOptions = $derived(view?.fields.singleSelectFields.find((f) => f.id === statusFieldId)?.options ?? []);

	function resetFilter() {
		onlyAssignedToMe = true;
		excludedColumnOptionIds = statusOptions.filter((o) => DONE_LIKE.test(o.name.trim())).map((o) => o.id);
	}
	let busy = $state(false);
	let error = $state<string | null>(null);

	const fail = (e: AppError) => {
		error = errorMessage(e);
	};

	/** Ejecuta `action` con la app ya creada, marcando ocupado y limpiando el error anterior. */
	async function withApp(action: (app: Nexus) => Promise<void>) {
		busy = true;
		error = null;
		const app = await nexus();
		if (app.isErr()) fail(app.error);
		else await action(app.value);
		busy = false;
	}

	/** Relee los Projects y avisa al resto de la app (barra lateral, Hoy, Kanban). */
	async function refreshConfigured(app: Nexus) {
		(await app.github.projects.configured.execute()).match({ ok: (list) => (configured = list), err: fail });
		notifyDataChanged();
	}

	const loadConfigured = () =>
		withApp(async (app) => {
			(await app.github.projects.configured.execute()).match({ ok: (list) => (configured = list), err: fail });
		});

	// Si la lista falla, el formulario se abre igual: la URL sigue funcionando.
	const startAdding = () =>
		withApp(async (app) => {
			const listing = await app.github.projects.available.execute();
			if (listing.isOk()) {
				available = listing.value;
				return;
			}
			available = { projects: [], inaccessibleOwners: [] };
			fail(listing.error);
		});

	const findByUrl = () =>
		withApp(async (app) => {
			const found = await app.github.projects.findByUrl.execute(projectUrl);
			if (found.isErr()) return fail(found.error);
			const project = found.value;
			if (available !== null && !available.projects.some((p) => p.nodeId === project.nodeId)) {
				available = { ...available, projects: [...available.projects, project] };
			}
			projectUrl = '';
			selected = project.nodeId;
			await loadFields(app);
		});

	function cancel() {
		available = null;
		selected = '';
		projectUrl = '';
		view = null;
		error = null;
	}

	/** Carga los campos del Project elegido con el mapeo propuesto como valor inicial. */
	async function loadFields(app: Nexus) {
		view = null;
		if (selected === '') return;
		(await app.github.projects.fields.execute(selected)).match({
			ok: (v) => {
				view = v;
				statusFieldId = v.suggested?.statusFieldId ?? '';
				estimateFieldId = v.suggested?.estimateFieldId ?? '';
				timeSpentFieldId = v.suggested?.timeSpentFieldId ?? '';
				resetFilter();
			},
			err: fail
		});
	}

	const chooseProject = () => withApp(loadFields);

	const save = (event: SubmitEvent) => {
		event.preventDefault();
		return withApp(async (app) => {
			const added = await app.github.projects.add.execute({
				projectNodeId: selected,
				statusFieldId,
				estimateFieldId: estimateFieldId === '' ? null : estimateFieldId,
				timeSpentFieldId: timeSpentFieldId === '' ? null : timeSpentFieldId,
				timeFieldUnit,
				importFilter: { onlyAssignedToMe, excludedColumnOptionIds }
			});
			if (added.isErr()) return fail(added.error);
			cancel();
			await refreshConfigured(app);
		});
	};

	const remove = (configId: string) =>
		withApp(async (app) => {
			const removed = await app.github.projects.remove.execute(configId);
			if (removed.isErr()) return fail(removed.error);
			await refreshConfigured(app);
		});

	const saveFilter = () =>
		withApp(async (app) => {
			if (editing === null) return;
			const { configId, ...filter } = editing;
			// Sin intercalarse con una sincronización en marcha, que trabaja con el filtro viejo.
			const changed = await withSyncLock(() => app.github.projects.changeImportFilter.execute(configId, filter));
			if (changed.isErr()) return fail(changed.error);
			editing = null;
			await refreshConfigured(app);
			// Las que ahora pasan el filtro y no estaban llegan con la descarga.
			void syncAllProjects();
		});

	const sync = (configId: string) =>
		withApp(async (app) => {
			const synced = await withSyncLock(() => app.github.projects.sync.execute(configId));
			if (synced.isErr()) return fail(synced.error);
			const { created, updated, removed, skipped } = synced.value.pull;
			const time = synced.value.push.pushed === 0 ? '' : ` · tiempo subido en ${synced.value.push.pushed}`;
			syncResults = {
				...syncResults,
				[configId]: `${created} nuevas · ${updated} actualizadas · ${removed} quitadas · ${skipped} fuera del filtro${time}`
			};
			await refreshConfigured(app);
		});

	const formatInstant = (epochMs: number) =>
		new Date(epochMs).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

	function filterSummary(config: GitHubProjectConfig): string {
		const who = config.importFilter.onlyAssignedToMe ? 'asignadas a mí' : 'de cualquiera';
		const excluded = config.columns.filter((c) => config.importFilter.excludedColumnOptionIds.includes(c.optionId)).map((c) => c.name);
		return excluded.length === 0 ? `Importa las ${who}` : `Importa las ${who}, salvo en ${excluded.join(', ')}`;
	}

	const isConfigured = (nodeId: string) => configured?.some((c) => c.project.nodeId === nodeId) ?? false;

	onMount(loadConfigured);
</script>

<section class="mt-5 rounded-lg border border-border bg-surface p-5" data-testid="github-projects">
	<div class="flex items-start gap-3">
		<div class="flex min-w-0 flex-1 flex-col gap-0.5">
			<h3 class="text-[13.5px] font-semibold">Projects seguidos</h3>
			<p class="text-xs text-text-3">Nexus sincroniza sus issues y sube el tiempo imputado al campo que elijas.</p>
		</div>
		{#if available === null}
			<button data-tip="Elegir un Project de GitHub para importar sus issues como tareas: elegir, mapear campos y filtrar" type="button" class="nx-btn nx-btn-primary" disabled={busy} onclick={startAdding} data-testid="project-add"
				>Añadir Project</button
			>
		{/if}
	</div>

	{#if configured === null}
		<div class="mt-4 flex flex-col gap-2" data-testid="projects-loading">
			{#each [0, 1] as i (i)}<div class="nx-skeleton h-16 rounded-lg"></div>{/each}
		</div>
	{:else if configured.length === 0 && available === null}
		<div class="mt-4 flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-border-strong px-6 py-8 text-center" data-testid="projects-empty">
			<p class="text-[13px] font-semibold">Sin Projects</p>
			<p class="max-w-[420px] text-[12.5px] text-text-2">Todavía no sigues ningún Project v2. Añade uno y sus issues llegarán como tareas; mientras tanto puedes usar tareas locales.</p>
		</div>
	{/if}

	{#if configured !== null && configured.length > 0}
		<ul class="mt-4 flex flex-col gap-3">
			{#each configured as config (config.id.value)}
				<li class="rounded-lg border border-border bg-elevated p-3.5 text-xs" data-testid="project-config">
					<div class="flex items-center gap-3">
						<div class="flex min-w-0 flex-1 flex-col gap-0.5">
							<span class="text-[13.5px] font-semibold break-words text-text" data-testid="project-name">{config.project.ownerLogin}#{config.project.number} · {config.project.title}</span>
							<span class="text-text-3">Projects v2 · {config.columns.length} columnas</span>
						</div>
						<button
							data-tip="Descargar ahora las issues del Project y subir la columna, la estimación y el tiempo cambiados en Nexus"
							type="button"
							class="nx-btn nx-btn-secondary nx-btn-sm"
							disabled={busy}
							onclick={() => sync(config.id.value)}
							data-testid="project-sync">Sincronizar</button
						>
						<button data-tip="Dejar de seguir este Project en Nexus; en GitHub no cambia nada" type="button" class="nx-btn nx-btn-ghost nx-btn-sm hover:text-err" disabled={busy} onclick={() => remove(config.id.value)} data-testid="project-remove"
							>Quitar</button
						>
					</div>
					<div class="mt-2.5 flex flex-wrap gap-1.5" data-testid="project-columns-chips">
						{#each config.columns as column (column.optionId)}
							<span class="inline-flex h-5 items-center gap-[5px] rounded-sm px-[7px] text-[11.5px] font-medium {config.importFilter.excludedColumnOptionIds.includes(column.optionId) ? 'opacity-55' : ''}" style="background: color-mix(in srgb, {columnTone(column.name)} 12%, transparent)"
								><span class="size-[7px] rounded-full" style="background: {columnTone(column.name)}"></span>{column.name}</span
							>
						{/each}
					</div>
					<p class="hidden">Columnas: <span data-testid="project-columns">{config.columns.map((c) => c.name).join(' · ')}</span></p>
					<p class="mt-1 text-text-3" data-testid="project-time-field">
						Tiempo imputado: {config.fieldMapping.timeSpentFieldId === null
							? 'no se sincroniza'
							: `se sincroniza en ${config.timeSync.fieldUnit === 'hours' ? 'horas' : 'minutos'}`}
					</p>
					<p class="mt-1 text-text-3">
						<span data-testid="project-last-pulled"
							>{config.lastPulledAt === null ? 'Nunca sincronizado' : `Última sincronización: ${formatInstant(config.lastPulledAt.epochMs)}`}</span
						>
						{#if syncResults[config.id.value] !== undefined}
							· <span class="text-text-2" data-testid="project-sync-result">{syncResults[config.id.value]}</span>
						{/if}
					</p>
					<ProjectWorkflow {config} onSaved={() => withApp(refreshConfigured)} />
					{#if editing?.configId === config.id.value}
						<div class="mt-3 space-y-2 rounded border border-border p-3">
							<ProjectImportFilter
								columns={config.columns.map((c) => ({ id: c.optionId, name: c.name }))}
								bind:onlyAssignedToMe={editing.onlyAssignedToMe}
								bind:excludedColumnOptionIds={editing.excludedColumnOptionIds}
							/>
							<div class="flex gap-2">
								<button data-tip="Guardar qué issues se importan de este Project"
									type="button"
									class="nx-btn nx-btn-primary nx-btn-sm"
									disabled={busy}
									onclick={saveFilter}
									data-testid="filter-save">Guardar filtro</button
								>
								<button data-tip="Descartar los cambios del filtro" type="button" class="px-2 text-text-3 hover:text-text" onclick={() => (editing = null)}>Cancelar</button>
							</div>
						</div>
					{:else}
						<p class="mt-1 text-text-3">
							<span data-testid="project-filter">{filterSummary(config)}</span>
							<button data-tip="Cambiar qué issues se importan: solo las asignadas a ti y qué columnas se excluyen"
								type="button"
								class="ml-2 text-text-3 underline hover:text-text"
								onclick={() =>
									(editing = {
										configId: config.id.value,
										onlyAssignedToMe: config.importFilter.onlyAssignedToMe,
										excludedColumnOptionIds: [...config.importFilter.excludedColumnOptionIds]
									})}
								data-testid="filter-edit">cambiar</button
							>
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if available !== null}
		{@const step = selected === '' ? 1 : view === null ? 1 : 2}
		<form class="mt-4 flex flex-col gap-4 rounded-lg border border-border-strong bg-elevated p-4 text-xs" onsubmit={save} data-testid="project-add-form" data-step={step}>
			<div class="flex items-center gap-2">
				<h4 class="flex-1 text-[13.5px] font-semibold">Añadir Project</h4>
				<span class="text-text-3">Tres pasos: elegir, mapear campos y filtrar.</span>
			</div>
			<ol class="flex items-center gap-2" aria-label="Pasos">
				{#each ['Elegir Project', 'Mapear campos', 'Filtro'] as label, i (label)}
					{@const reached = i === 0 || view !== null}
					<li class="flex items-center gap-2 {i > 0 ? 'flex-1' : ''}">
						{#if i > 0}<span class="h-px flex-1 {reached ? 'bg-accent-solid' : 'bg-border'}"></span>{/if}
						<span class="num inline-flex size-[22px] items-center justify-center rounded-full text-[11px] font-semibold {reached ? 'bg-accent-solid text-on-accent' : 'bg-hover text-text-3'}" data-testid="project-step" data-reached={reached}>{i + 1}</span>
						<span class="text-[12.5px] {reached ? 'font-medium text-text' : 'text-text-3'}">{label}</span>
					</li>
				{/each}
			</ol>

			<fieldset class="flex flex-col gap-3">
				<legend class="mb-2 text-[11px] font-semibold tracking-wide text-text-3 uppercase">1 · Elige un Project</legend>
			<label class="block">
					<span class="text-text-3">Project</span>
					<select class="nx-field mt-1 w-full" bind:value={selected} onchange={chooseProject} data-testid="project-select">
						<option value="">Elige un Project…</option>
						{#each available.projects as project (project.nodeId)}
							<option value={project.nodeId} disabled={isConfigured(project.nodeId)}
								>{project.ownerLogin}#{project.number} · {project.title}</option
							>
						{/each}
					</select>
				</label>

				<div>
					<span class="text-text-3">¿No está en la lista? Pega su URL</span>
					<div class="mt-1 flex gap-2">
						<input
							type="url"
							spellcheck="false"
							placeholder="https://github.com/orgs/…/projects/14"
							class="nx-field flex-1"
							bind:value={projectUrl}
							onkeydown={(e) => {
								if (e.key === 'Enter') {
									e.preventDefault();
									void findByUrl();
								}
							}}
							data-testid="project-url-input"
						/>
						<button data-tip="Buscar el Project por su URL de GitHub"
							type="button"
							class="nx-btn nx-btn-secondary"
							disabled={busy || projectUrl.trim() === ''}
							onclick={findByUrl}
							data-testid="project-url-find">Buscar</button
						>
					</div>
				</div>

				{#if available.inaccessibleOwners.length > 0}
					<p class="text-warn" data-testid="projects-inaccessible">
						El token no puede leer los Projects de {available.inaccessibleOwners.map((o) => `@${o}`).join(', ')}. Con un token
						clásico hace falta el permiso <code>read:project</code> (y <code>project</code> para escribir); con uno de grano
						fino, el permiso de organización «Projects» en cada organización.
					</p>
				{/if}

			</fieldset>

			{#if view !== null}
				<fieldset class="flex flex-col gap-3 border-t border-border pt-4">
					<legend class="mb-2 text-[11px] font-semibold tracking-wide text-text-3 uppercase">2 · Mapea los campos</legend>
				<label class="block">
						<span class="text-text-3">Columnas del Kanban (campo single-select)</span>
						<select class="nx-field mt-1 w-full" bind:value={statusFieldId} onchange={resetFilter} data-testid="field-status">
							{#each view.fields.singleSelectFields as field (field.id)}
								<option value={field.id}>{field.name} ({field.options.length} opciones)</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="text-text-3">Estimación (campo numérico)</span>
						<select class="nx-field mt-1 w-full" bind:value={estimateFieldId} data-testid="field-estimate">
							<option value="">No sincronizar</option>
							{#each view.fields.numberFields as field (field.id)}
								<option value={field.id}>{field.name}</option>
							{/each}
						</select>
					</label>
					<div class="flex gap-3">
						<label class="block flex-1">
							<span class="text-text-3">Tiempo imputado (campo numérico)</span>
							<select class="nx-field mt-1 w-full" bind:value={timeSpentFieldId} data-testid="field-time-spent">
								<option value="">No sincronizar</option>
								{#each view.fields.numberFields as field (field.id)}
									<option value={field.id}>{field.name}</option>
								{/each}
							</select>
						</label>
						<label class="block">
							<span class="text-text-3">Unidad (estimación y tiempo)</span>
							<select class="nx-field mt-1" bind:value={timeFieldUnit} data-testid="field-time-unit">
								<option value="hours">horas</option>
								<option value="minutes">minutos</option>
							</select>
						</label>
					</div>
				</fieldset>
				<fieldset class="flex flex-col gap-2 border-t border-border pt-4">
					<legend class="mb-2 text-[11px] font-semibold tracking-wide text-text-3 uppercase">3 · Qué tareas entran</legend>
					<ProjectImportFilter columns={statusOptions} bind:onlyAssignedToMe bind:excludedColumnOptionIds />
				</fieldset>
			{/if}

			<div class="flex justify-end gap-2 border-t border-border pt-3">
				<button data-tip="No añadir el Project (Esc)" type="button" class="nx-btn nx-btn-ghost" onclick={cancel} data-testid="project-cancel">Cancelar</button>
				<button data-tip="Empezar a seguir el Project con este mapeo de campos y este filtro" type="submit" class="nx-btn nx-btn-primary" disabled={busy || view === null || statusFieldId === ''} data-testid="project-save">Añadir Project</button>
			</div>
		</form>
	{/if}

	{#if error !== null}
		<p class="mt-4 text-xs text-err" role="alert" data-testid="projects-error">{error}</p>
	{/if}
</section>
