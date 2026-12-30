<script lang="ts">
	import { untrack } from 'svelte';
	import { Building2, Folder, Plus, X } from '@lucide/svelte';
	import { SyncScope } from '#core/domain/project/sync-scope';
	import { dataVersion } from '../data-version.svelte';
	import { errorMessage } from '../error-message';
	import { loadGitHubInbox, refreshGitHubInbox } from '../github-inbox.svelte';
	import { nexus } from '../nexus';
	import { syncAllProjects, withSyncLock } from '../sync-status.svelte';
	import { t } from '../i18n';

	/** Saved as a whole and not entry by entry: with the first of two, everything of the second would leave and come back. */
	let saved = $state<readonly string[]>([]);
	let draft = $state<readonly string[]>([]);
	let suggestions = $state<readonly string[]>([]);
	let text = $state('');
	let error = $state<string | null>(null);
	let status = $state<'idle' | 'saving' | 'saved'>('idle');
	const changed = $derived(JSON.stringify(draft) !== JSON.stringify(saved));
	const offered = $derived(suggestions.filter((s) => !draft.some((d) => d.toLowerCase() === s.toLowerCase())));

	$effect(() => {
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const scope = await app.value.github.scope.get.execute();
			if (scope.isErr()) error = errorMessage(scope.error);
			else saved = draft = scope.value.entries;
		})();
	});

	// Again on connecting the account, which is on this same page.
	$effect(() => {
		void dataVersion.value;
		if (untrack(() => suggestions.length) > 0) return;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const owners = await app.value.github.scope.suggestions.execute();
			if (owners.isOk()) suggestions = owners.value;
		})();
	});

	function add(entry: string): boolean {
		const next = SyncScope.of([...draft, entry]);
		status = 'idle';
		error = next.isErr() ? t('settings.scope.invalid', { entry: entry.trim() }) : null;
		if (next.isOk()) draft = next.value.entries;
		return next.isOk();
	}

	function remove(entry: string) {
		status = 'idle';
		draft = draft.filter((e) => e !== entry);
	}

	async function save() {
		status = 'saving';
		const app = await nexus();
		if (app.isErr()) return;
		// A download already running would bring back what this leaves out.
		const result = await withSyncLock(() => app.value.github.scope.change.execute(draft));
		if (result.isErr()) {
			status = 'idle';
			error = errorMessage(result.error);
			return;
		}
		saved = draft = result.value.entries;
		await loadGitHubInbox();
		status = 'saved';
		void syncAllProjects();
		// What comes in now was there before: it isn't news.
		void refreshGitHubInbox({ quiet: true });
	}
</script>

<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="scope-settings">
	<h2 class="text-[13.5px] font-semibold">{t('settings.scope.title')}</h2>
	<p class="mt-1 text-[12.5px] text-text-2">{t('settings.scope.help')}</p>
	<ul class="mt-3 flex min-h-8 flex-wrap items-center gap-2" data-testid="scope-entries">
		{#each draft as entry (entry)}
			<li class="num inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-elevated pr-1 pl-2.5 text-[12.5px]" data-testid="scope-entry" data-entry={entry}>
				{#if entry.includes('/')}<Folder size={13} strokeWidth={1.75} class="text-text-3" aria-hidden="true" />{:else}<Building2 size={13} strokeWidth={1.75} class="text-text-3" aria-hidden="true" />{/if}{entry}
				<button type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label={t('settings.scope.remove', { entry })} data-tip={t('settings.scope.remove', { entry })} onclick={() => remove(entry)} data-testid="scope-remove"><X size={13} strokeWidth={1.75} /></button>
			</li>
		{:else}
			<li class="text-[12.5px] text-text-3" data-testid="scope-everything">{t('settings.scope.everything')}</li>
		{/each}
	</ul>
	<form
		class="mt-3 flex flex-wrap items-center gap-2"
		onsubmit={(e) => {
			e.preventDefault();
			if (add(text)) text = '';
		}}
	>
		<input bind:value={text} class="nx-field num w-[260px]" placeholder={t('settings.scope.placeholder')} aria-label={t('settings.scope.label')} data-testid="scope-new" />
		<button type="submit" class="nx-btn nx-btn-secondary" disabled={text.trim() === ''} data-tip={t('settings.scope.addTip')} data-testid="scope-add"><Plus size={13} strokeWidth={2} aria-hidden="true" />{t('settings.scope.add')}</button>
		{#each offered as owner (owner)}
			<button type="button" class="num inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-border-strong px-2.5 text-xs text-text-2 hover:bg-hover hover:text-text" data-tip={t('settings.scope.suggestionTip', { owner })} onclick={() => add(owner)} data-testid="scope-suggestion" data-owner={owner}><Plus size={12} strokeWidth={2} aria-hidden="true" />{owner}</button>
		{/each}
	</form>
	{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="scope-error">{error}</p>{/if}
	<div class="mt-4 flex items-center gap-3 border-t border-border pt-4">
		<p class="flex-1 text-xs text-text-3">{t('settings.scope.consequence')}</p>
		{#if status === 'saved' && !changed}<span class="text-[12px] text-ok" role="status" data-testid="scope-saved">{t('settings.saved')}</span>{/if}
		<button type="button" class="nx-btn nx-btn-primary" disabled={!changed || status === 'saving'} data-tip={t('settings.scope.saveTip')} onclick={save} data-testid="scope-save">{t('settings.scope.save')}</button>
	</div>
</section>
