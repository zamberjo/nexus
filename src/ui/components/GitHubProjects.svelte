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
	import ColumnChip from './ColumnChip.svelte';
	import { notifyDataChanged } from '../data-version.svelte';
	import { syncAllProjects, withSyncLock } from '../sync-status.svelte';
	import { locale, t } from '../i18n';

	// Projects Nexus follows, and the form to add another with its Custom Fields mapping.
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
	/** Project whose filter is being edited, with the values being edited. */
	let editing = $state<{ configId: string; onlyAssignedToMe: boolean; excludedColumnOptionIds: string[] } | null>(null);

	/** Result of the last sync of each Project in this session. */
	let syncResults = $state<Record<string, string>>({});

	const DONE_LIKE = /^(done|closed|cancel+ed|hecho|terminad[ao]|cerrad[ao]|cancelad[ao])$/i;

	/** Options of the chosen Status field; the ones that look "done" are excluded by default. */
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

	/** Runs `action` with the app already created, setting busy and clearing the previous error. */
	async function withApp(action: (app: Nexus) => Promise<void>) {
		busy = true;
		error = null;
		const app = await nexus();
		if (app.isErr()) fail(app.error);
		else await action(app.value);
		busy = false;
	}

	/** Reloads the Projects and notifies the rest of the app (sidebar, Today, Kanban). */
	async function refreshConfigured(app: Nexus) {
		(await app.github.projects.configured.execute()).match({ ok: (list) => (configured = list), err: fail });
		notifyDataChanged();
	}

	const loadConfigured = () =>
		withApp(async (app) => {
			(await app.github.projects.configured.execute()).match({ ok: (list) => (configured = list), err: fail });
		});

	// If listing fails the form opens anyway: entering the URL still works.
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

	/** Loads the chosen Project's fields, with the proposed mapping as initial value. */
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
			// Not interleaved with a running sync, which works with the old filter.
			const changed = await withSyncLock(() => app.github.projects.changeImportFilter.execute(configId, filter));
			if (changed.isErr()) return fail(changed.error);
			editing = null;
			await refreshConfigured(app);
			// Items that now pass the filter and were missing arrive with the download.
			void syncAllProjects();
		});

	const sync = (configId: string) =>
		withApp(async (app) => {
			const synced = await withSyncLock(() => app.github.projects.sync.execute(configId));
			if (synced.isErr()) return fail(synced.error);
			syncResults = {
				...syncResults,
				[configId]: t('settings.projects.syncResult', { ...synced.value.pull, pushed: synced.value.push.pushed })
			};
			await refreshConfigured(app);
		});

	const formatInstant = (epochMs: number) =>
		new Date(epochMs).toLocaleString(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

	function filterSummary(config: GitHubProjectConfig): string {
		const who = t(config.importFilter.onlyAssignedToMe ? 'settings.projects.filterAssignedToMe' : 'settings.projects.filterAnyone');
		const excluded = config.columns.filter((c) => config.importFilter.excludedColumnOptionIds.includes(c.optionId)).map((c) => c.name);
		return excluded.length === 0
			? t('settings.projects.filterSummary', { who })
			: t('settings.projects.filterSummaryExcept', { who, columns: excluded.join(', ') });
	}

	const isConfigured = (nodeId: string) => configured?.some((c) => c.project.nodeId === nodeId) ?? false;

	onMount(loadConfigured);
</script>

<section class="mt-5 rounded-lg border border-border bg-surface p-5" data-testid="github-projects">
	<div class="flex items-start gap-3">
		<div class="flex min-w-0 flex-1 flex-col gap-0.5">
			<h3 class="text-[13.5px] font-semibold">{t('settings.projects.title')}</h3>
			<p class="text-xs text-text-3">{t('settings.projects.help')}</p>
		</div>
		{#if available === null}
			<button data-tip={t('settings.projects.addTip')} type="button" class="nx-btn nx-btn-primary" disabled={busy} onclick={startAdding} data-testid="project-add"
				>{t('settings.projects.add')}</button
			>
		{/if}
	</div>

	{#if configured === null}
		<div class="mt-4 flex flex-col gap-2" data-testid="projects-loading">
			{#each [0, 1] as i (i)}<div class="nx-skeleton h-16 rounded-lg"></div>{/each}
		</div>
	{:else if configured.length === 0 && available === null}
		<div class="mt-4 flex flex-col items-center gap-1.5 rounded-lg border border-dashed border-border-strong px-6 py-8 text-center" data-testid="projects-empty">
			<p class="text-[13px] font-semibold">{t('settings.projects.emptyTitle')}</p>
			<p class="max-w-[420px] text-[12.5px] text-text-2">{t('settings.projects.emptyText')}</p>
		</div>
	{/if}

	{#if configured !== null && configured.length > 0}
		<ul class="mt-4 flex flex-col gap-3">
			{#each configured as config (config.id.value)}
				<li class="rounded-lg border border-border bg-elevated p-3.5 text-xs" data-testid="project-config">
					<div class="flex items-center gap-3">
						<div class="flex min-w-0 flex-1 flex-col gap-0.5">
							<span class="text-[13.5px] font-semibold break-words text-text" data-testid="project-name">{config.project.ownerLogin}#{config.project.number} · {config.project.title}</span>
							<span class="text-text-3">{t('settings.projects.meta', { count: config.columns.length })}</span>
						</div>
						<button
							data-tip={t('settings.projects.syncTip')}
							type="button"
							class="nx-btn nx-btn-secondary nx-btn-sm"
							disabled={busy}
							onclick={() => sync(config.id.value)}
							data-testid="project-sync">{t('settings.projects.sync')}</button
						>
						<button data-tip={t('settings.projects.removeTip')} type="button" class="nx-btn nx-btn-ghost nx-btn-sm hover:text-err" disabled={busy} onclick={() => remove(config.id.value)} data-testid="project-remove"
							>{t('settings.projects.remove')}</button
						>
					</div>
					<div class="mt-2.5 flex flex-wrap gap-1.5" data-testid="project-columns-chips">
						{#each config.columns as column (column.optionId)}
							<span class={config.importFilter.excludedColumnOptionIds.includes(column.optionId) ? 'opacity-55' : ''}><ColumnChip current={column} /></span>
						{/each}
					</div>
					<p class="hidden">{t('settings.projects.columns')}<span data-testid="project-columns">{config.columns.map((c) => c.name).join(' · ')}</span></p>
					<p class="mt-1 text-text-3" data-testid="project-time-field">
						{t('settings.projects.timeField', {
							value:
								config.fieldMapping.timeSpentFieldId === null
									? t('settings.projects.timeNotSynced')
									: t('settings.projects.timeSyncedIn', { unit: t(config.timeSync.fieldUnit === 'hours' ? 'settings.projects.hours' : 'settings.projects.minutes') })
						})}
					</p>
					<p class="mt-1 text-text-3">
						<span data-testid="project-last-pulled"
							>{config.lastPulledAt === null ? t('settings.projects.neverSynced') : t('settings.projects.lastSynced', { when: formatInstant(config.lastPulledAt.epochMs) })}</span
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
								<button data-tip={t('settings.projects.saveFilterTip')}
									type="button"
									class="nx-btn nx-btn-primary nx-btn-sm"
									disabled={busy}
									onclick={saveFilter}
									data-testid="filter-save">{t('settings.projects.saveFilter')}</button
								>
								<button data-tip={t('settings.projects.cancelFilterTip')} type="button" class="px-2 text-text-3 hover:text-text" onclick={() => (editing = null)}>{t('common.cancel')}</button>
							</div>
						</div>
					{:else}
						<p class="mt-1 text-text-3">
							<span data-testid="project-filter">{filterSummary(config)}</span>
							<button data-tip={t('settings.projects.editFilterTip')}
								type="button"
								class="ml-2 text-text-3 underline hover:text-text"
								onclick={() =>
									(editing = {
										configId: config.id.value,
										onlyAssignedToMe: config.importFilter.onlyAssignedToMe,
										excludedColumnOptionIds: [...config.importFilter.excludedColumnOptionIds]
									})}
								data-testid="filter-edit">{t('settings.projects.editFilter')}</button
							>
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	{#if available !== null}
		{const step = $derived(selected === '' ? 1 : view === null ? 1 : 2)}
		<form class="mt-4 flex flex-col gap-4 rounded-lg border border-border-strong bg-elevated p-4 text-xs" onsubmit={save} data-testid="project-add-form" data-step={step}>
			<div class="flex items-center gap-2">
				<h4 class="flex-1 text-[13.5px] font-semibold">{t('settings.projects.add')}</h4>
				<span class="text-text-3">{t('settings.projects.form.threeSteps')}</span>
			</div>
			<ol class="flex items-center gap-2" aria-label={t('settings.projects.form.stepsLabel')}>
				{#each [t('settings.projects.form.steps.choose'), t('settings.projects.form.steps.map'), t('settings.projects.form.steps.filter')] as label, i (label)}
					{const reached = $derived(i === 0 || view !== null)}
					<li class="flex items-center gap-2 {i > 0 ? 'flex-1' : ''}">
						{#if i > 0}<span class="h-px flex-1 {reached ? 'bg-accent-solid' : 'bg-border'}"></span>{/if}
						<span class="num inline-flex size-[22px] items-center justify-center rounded-full text-[11px] font-semibold {reached ? 'bg-accent-solid text-on-accent' : 'bg-hover text-text-3'}" data-testid="project-step" data-reached={reached}>{i + 1}</span>
						<span class="text-[12.5px] {reached ? 'font-medium text-text' : 'text-text-3'}">{label}</span>
					</li>
				{/each}
			</ol>

			<fieldset class="flex flex-col gap-3">
				<legend class="mb-2 text-[11px] font-semibold tracking-wide text-text-3 uppercase">{t('settings.projects.form.chooseLegend')}</legend>
			<label class="block">
					<span class="text-text-3">{t('settings.projects.form.project')}</span>
					<select class="nx-field mt-1 w-full" bind:value={selected} onchange={chooseProject} data-testid="project-select">
						<option value="">{t('settings.projects.form.choosePlaceholder')}</option>
						{#each available.projects as project (project.nodeId)}
							<option value={project.nodeId} disabled={isConfigured(project.nodeId)}
								>{project.ownerLogin}#{project.number} · {project.title}</option
							>
						{/each}
					</select>
				</label>

				<div>
					<span class="text-text-3">{t('settings.projects.form.byUrl')}</span>
					<div class="mt-1 flex gap-2">
						<input
							type="url"
							spellcheck="false"
							placeholder={t('settings.projects.form.urlPlaceholder')}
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
						<button data-tip={t('settings.projects.form.findTip')}
							type="button"
							class="nx-btn nx-btn-secondary"
							disabled={busy || projectUrl.trim() === ''}
							onclick={findByUrl}
							data-testid="project-url-find">{t('settings.projects.form.find')}</button
						>
					</div>
				</div>

				{#if available.inaccessibleOwners.length > 0}
					<p class="text-warn" data-testid="projects-inaccessible">
						{t('settings.projects.form.inaccessibleBefore', { owners: available.inaccessibleOwners.map((o) => `@${o}`).join(', ') })}<code>{'read:project'}</code>{t('settings.projects.form.inaccessibleMiddle')}<code>{'project'}</code>{t('settings.projects.form.inaccessibleAfter')}
					</p>
				{/if}

			</fieldset>

			{#if view !== null}
				<fieldset class="flex flex-col gap-3 border-t border-border pt-4">
					<legend class="mb-2 text-[11px] font-semibold tracking-wide text-text-3 uppercase">{t('settings.projects.form.mapLegend')}</legend>
				<label class="block">
						<span class="text-text-3">{t('settings.projects.form.statusField')}</span>
						<select class="nx-field mt-1 w-full" bind:value={statusFieldId} onchange={resetFilter} data-testid="field-status">
							{#each view.fields.singleSelectFields as field (field.id)}
								<option value={field.id}>{t('settings.projects.form.fieldWithOptions', { name: field.name, count: field.options.length })}</option>
							{/each}
						</select>
					</label>
					<label class="block">
						<span class="text-text-3">{t('settings.projects.form.estimateField')}</span>
						<select class="nx-field mt-1 w-full" bind:value={estimateFieldId} data-testid="field-estimate">
							<option value="">{t('settings.projects.form.doNotSync')}</option>
							{#each view.fields.numberFields as field (field.id)}
								<option value={field.id}>{field.name}</option>
							{/each}
						</select>
					</label>
					<div class="flex gap-3">
						<label class="block flex-1">
							<span class="text-text-3">{t('settings.projects.form.timeSpentField')}</span>
							<select class="nx-field mt-1 w-full" bind:value={timeSpentFieldId} data-testid="field-time-spent">
								<option value="">{t('settings.projects.form.doNotSync')}</option>
								{#each view.fields.numberFields as field (field.id)}
									<option value={field.id}>{field.name}</option>
								{/each}
							</select>
						</label>
						<label class="block">
							<span class="text-text-3">{t('settings.projects.form.unit')}</span>
							<select class="nx-field mt-1" bind:value={timeFieldUnit} data-testid="field-time-unit">
								<option value="hours">{t('settings.projects.hours')}</option>
								<option value="minutes">{t('settings.projects.minutes')}</option>
							</select>
						</label>
					</div>
				</fieldset>
				<fieldset class="flex flex-col gap-2 border-t border-border pt-4">
					<legend class="mb-2 text-[11px] font-semibold tracking-wide text-text-3 uppercase">{t('settings.projects.form.filterLegend')}</legend>
					<ProjectImportFilter columns={statusOptions} bind:onlyAssignedToMe bind:excludedColumnOptionIds />
				</fieldset>
			{/if}

			<div class="flex justify-end gap-2 border-t border-border pt-3">
				<button data-tip={t('settings.projects.form.cancelTip')} type="button" class="nx-btn nx-btn-ghost" onclick={cancel} data-testid="project-cancel">{t('common.cancel')}</button>
				<button data-tip={t('settings.projects.form.saveTip')} type="submit" class="nx-btn nx-btn-primary" disabled={busy || view === null || statusFieldId === ''} data-testid="project-save">{t('settings.projects.add')}</button>
			</div>
		</form>
	{/if}

	{#if error !== null}
		<p class="mt-4 text-xs text-err" role="alert" data-testid="projects-error">{error}</p>
	{/if}
</section>
