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
				timeFieldUnit
			});
			if (added.isErr()) return fail(added.error);
			cancel();
			(await app.github.projects.configured.execute()).match({ ok: (list) => (configured = list), err: fail });
		});
	};

	const remove = (configId: string) =>
		withApp(async (app) => {
			const removed = await app.github.projects.remove.execute(configId);
			if (removed.isErr()) return fail(removed.error);
			(await app.github.projects.configured.execute()).match({ ok: (list) => (configured = list), err: fail });
		});

	const isConfigured = (nodeId: string) => configured?.some((c) => c.project.nodeId === nodeId) ?? false;

	onMount(loadConfigured);
</script>

<div class="mt-8 border-t border-neutral-800 pt-6" data-testid="github-projects">
	<h3 class="text-xs font-semibold uppercase tracking-wide text-neutral-400">Projects</h3>

	{#if configured !== null && configured.length === 0}
		<p class="mt-3 text-xs text-neutral-500" data-testid="projects-empty">Todavía no sigues ningún Project v2.</p>
	{/if}

	{#if configured !== null && configured.length > 0}
		<ul class="mt-3 space-y-3">
			{#each configured as config (config.id.value)}
				<li class="rounded border border-neutral-800 p-3 text-xs" data-testid="project-config">
					<div class="flex items-baseline justify-between gap-4">
						<span class="text-sm text-neutral-100" data-testid="project-name"
							>{config.project.ownerLogin}#{config.project.number} · {config.project.title}</span
						>
						<button
							type="button"
							class="text-neutral-500 hover:text-red-400 disabled:opacity-50"
							disabled={busy}
							onclick={() => remove(config.id.value)}
							data-testid="project-remove">Quitar</button
						>
					</div>
					<p class="mt-2 text-neutral-500">
						Columnas: <span class="text-neutral-300" data-testid="project-columns">{config.columns.map((c) => c.name).join(' · ')}</span>
					</p>
					<p class="mt-1 text-neutral-500" data-testid="project-time-field">
						Tiempo imputado: {config.fieldMapping.timeSpentFieldId === null
							? 'no se sincroniza'
							: `se sincroniza en ${config.timeSync.fieldUnit === 'hours' ? 'horas' : 'minutos'}`}
					</p>
				</li>
			{/each}
		</ul>
	{/if}

	{#if available === null}
		<button
			type="button"
			class="mt-4 rounded border border-neutral-700 px-3 py-1.5 text-xs hover:border-neutral-500 disabled:opacity-50"
			disabled={busy}
			onclick={startAdding}
			data-testid="project-add">Añadir Project</button
		>
	{:else}
		<form class="mt-4 space-y-3 rounded border border-neutral-800 p-4 text-xs" onsubmit={save}>
			<label class="block">
				<span class="text-neutral-500">Project</span>
				<select class="mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-neutral-100" bind:value={selected} onchange={chooseProject} data-testid="project-select">
					<option value="">Elige un Project…</option>
					{#each available.projects as project (project.nodeId)}
						<option value={project.nodeId} disabled={isConfigured(project.nodeId)}
							>{project.ownerLogin}#{project.number} · {project.title}</option
						>
					{/each}
				</select>
			</label>

			<div>
				<span class="text-neutral-500">¿No está en la lista? Pega su URL</span>
				<div class="mt-1 flex gap-2">
					<input
						type="url"
						spellcheck="false"
						placeholder="https://github.com/orgs/…/projects/14"
						class="flex-1 rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-neutral-100 outline-none focus:border-neutral-400"
						bind:value={projectUrl}
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								void findByUrl();
							}
						}}
						data-testid="project-url-input"
					/>
					<button
						type="button"
						class="rounded border border-neutral-700 px-3 py-1.5 hover:border-neutral-500 disabled:opacity-50"
						disabled={busy || projectUrl.trim() === ''}
						onclick={findByUrl}
						data-testid="project-url-find">Buscar</button
					>
				</div>
			</div>

			{#if available.inaccessibleOwners.length > 0}
				<p class="text-amber-400/90" data-testid="projects-inaccessible">
					El token no puede leer los Projects de {available.inaccessibleOwners.map((o) => `@${o}`).join(', ')}. Con un token
					clásico hace falta el permiso <code>read:project</code> (y <code>project</code> para escribir); con uno de grano
					fino, el permiso de organización «Projects» en cada organización.
				</p>
			{/if}

			{#if view !== null}
				<label class="block">
					<span class="text-neutral-500">Columnas del Kanban (campo single-select)</span>
					<select class="mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-neutral-100" bind:value={statusFieldId} data-testid="field-status">
						{#each view.fields.singleSelectFields as field (field.id)}
							<option value={field.id}>{field.name} ({field.options.length} opciones)</option>
						{/each}
					</select>
				</label>
				<label class="block">
					<span class="text-neutral-500">Estimación (campo numérico)</span>
					<select class="mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-neutral-100" bind:value={estimateFieldId} data-testid="field-estimate">
						<option value="">No sincronizar</option>
						{#each view.fields.numberFields as field (field.id)}
							<option value={field.id}>{field.name}</option>
						{/each}
					</select>
				</label>
				<div class="flex gap-3">
					<label class="block flex-1">
						<span class="text-neutral-500">Tiempo imputado (campo numérico)</span>
						<select class="mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-neutral-100" bind:value={timeSpentFieldId} data-testid="field-time-spent">
							<option value="">No sincronizar</option>
							{#each view.fields.numberFields as field (field.id)}
								<option value={field.id}>{field.name}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="text-neutral-500">Unidad</span>
						<select class="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-neutral-100" bind:value={timeFieldUnit} data-testid="field-time-unit">
							<option value="hours">horas</option>
							<option value="minutes">minutos</option>
						</select>
					</label>
				</div>
			{/if}

			<div class="flex gap-2 pt-1">
				<button
					type="submit"
					class="rounded bg-neutral-100 px-3 py-1.5 font-semibold text-neutral-900 disabled:opacity-50"
					disabled={busy || view === null || statusFieldId === ''}
					data-testid="project-save">Guardar</button
				>
				<button type="button" class="rounded px-3 py-1.5 text-neutral-500 hover:text-neutral-200" onclick={cancel} data-testid="project-cancel">Cancelar</button>
			</div>
		</form>
	{/if}

	{#if error !== null}
		<p class="mt-4 text-xs text-red-400" role="alert" data-testid="projects-error">{error}</p>
	{/if}
</div>
