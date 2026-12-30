<script lang="ts">
	import { Bookmark, CircleCheck, Folder, Pencil, Plus, Trash2, X } from '@lucide/svelte';
	import type { FollowLevel, FollowedRepository, SavedSearch } from '#core/application/ports/github-inbox';
	import { SyncScope } from '#core/domain/project/sync-scope';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { dataVersion, notifyDataChanged } from '../data-version.svelte';
	import { loadGitHubInbox, refreshGitHubInbox } from '../github-inbox.svelte';
	import { preferences, updatePreferences } from '../preferences.svelte';
	import { t } from '../i18n';

	/**
	 * GitHub Inbox settings: which repos you follow and how much noise you want
	 * from each, whether other people's drafts show, and saved searches (a named
	 * GitHub filter).
	 */
	const LEVELS: readonly { value: FollowLevel; label: string; tip: string }[] = [
		{ value: 'silent', label: t('settings.inbox.levels.silent.label'), tip: t('settings.inbox.levels.silent.tip') },
		{ value: 'releases', label: t('settings.inbox.levels.releases.label'), tip: t('settings.inbox.levels.releases.tip') },
		{ value: 'prs', label: t('settings.inbox.levels.prs.label'), tip: t('settings.inbox.levels.prs.tip') },
		{ value: 'all', label: t('settings.inbox.levels.all.label'), tip: t('settings.inbox.levels.all.tip') }
	];

	const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

	let scope = $state<SyncScope>(SyncScope.EVERYTHING);
	let follows = $state<readonly FollowedRepository[]>([]);
	let searches = $state<readonly SavedSearch[]>([]);
	let newRepo = $state('');
	let error = $state<string | null>(null);
	/** Search form: `id` null means a new search. */
	let form = $state<{ id: string | null; name: string; query: string }>({ id: null, name: '', query: '' });
	let check = $state<{ state: 'idle' } | { state: 'checking' } | { state: 'ok'; total: number } | { state: 'error'; message: string }>({ state: 'idle' });
	let checkTimer: ReturnType<typeof setTimeout> | null = null;

	$effect(() => {
		void dataVersion.value;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const [f, s] = await Promise.all([app.value.inbox.follows.list.execute(), app.value.inbox.searches.list.execute()]);
			if (f.isOk()) follows = f.value;
			const limits = await app.value.github.scope.get.execute();
			if (limits.isOk()) scope = limits.value;
			if (s.isOk()) searches = s.value;
		})();
	});

	async function follow(repository: string, level: FollowLevel | null) {
		const app = await nexus();
		if (app.isErr()) return false;
		const done = await app.value.inbox.follows.follow.execute(repository, level);
		if (done.isErr()) {
			error = errorMessage(done.error);
			return false;
		}
		error = null;
		notifyDataChanged();
		void refreshGitHubInbox();
		return true;
	}

	async function setHideOthersDrafts(value: boolean) {
		const failure = await updatePreferences({ hideOthersDrafts: value });
		error = failure === null ? null : errorMessage(failure);
		// The filter applies to the stored copy: no need to ask GitHub again.
		await loadGitHubInbox();
	}

	async function setNotifyUrgent(value: boolean) {
		const failure = await updatePreferences({ notifyUrgent: value });
		error = failure === null ? null : errorMessage(failure);
	}

	async function setNotifyDescriptions(value: boolean) {
		const failure = await updatePreferences({ notifyDescriptions: value });
		error = failure === null ? null : errorMessage(failure);
	}

	async function addRepo(event: SubmitEvent) {
		event.preventDefault();
		if (await follow(newRepo, 'prs')) newRepo = '';
	}

	/** Validates the query against GitHub while typing (after a half-second pause). */
	function scheduleCheck() {
		if (checkTimer !== null) clearTimeout(checkTimer);
		const query = form.query.trim();
		if (query === '') {
			check = { state: 'idle' };
			return;
		}
		check = { state: 'checking' };
		checkTimer = setTimeout(async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const got = await app.value.inbox.searches.run.execute(query);
			if (form.query.trim() !== query) return;
			check = got.isErr() ? { state: 'error', message: errorMessage(got.error) } : { state: 'ok', total: got.value.total };
		}, 500);
	}

	async function saveSearch(event: SubmitEvent) {
		event.preventDefault();
		const app = await nexus();
		if (app.isErr()) return;
		const saved = await app.value.inbox.searches.save.execute(form.id, form.name, form.query);
		if (saved.isErr()) {
			error = errorMessage(saved.error);
			return;
		}
		error = null;
		form = { id: null, name: '', query: '' };
		check = { state: 'idle' };
		notifyDataChanged();
	}

	async function removeSearch(search: SavedSearch) {
		const app = await nexus();
		if (app.isErr()) return;
		const removed = await app.value.inbox.searches.remove.execute(search.id);
		if (removed.isOk()) notifyDataChanged();
	}

	const card = 'mt-4 overflow-hidden rounded-lg border border-border bg-surface';
	const cardHeader = 'border-b border-border px-[18px] pt-4 pb-3.5';
	const field = 'nx-field nx-field-sm';
</script>

<div id="github-inbox" data-testid="github-inbox-settings">
	<section class={card} data-testid="follows-settings">
		<div class={cardHeader}>
			<h2 class="text-sm font-semibold">{t('settings.inbox.follows.title')}</h2>
			<p class="mt-0.5 text-[12.5px] text-text-2">{t('settings.inbox.follows.help')}</p>
		</div>
		<p class="flex flex-wrap gap-x-4 gap-y-1 border-b border-border bg-bg px-[18px] py-3 text-xs text-text-2">
			{#each LEVELS as level (level.value)}<span><strong class="font-semibold">{level.label}</strong> · {lowerFirst(level.tip)}</span>{/each}
		</p>
		{#each follows as f (f.repository)}
			<div class="flex items-center gap-3 border-b border-border px-[18px] py-[11px]" data-testid="follow-row" data-repo={f.repository}>
				<span class="inline-flex size-7 flex-none items-center justify-center rounded-md bg-hover"><Folder size={15} strokeWidth={1.75} aria-hidden="true" /></span>
				<span class="num min-w-0 flex-1 truncate text-[12.5px] font-semibold">{f.repository}{#if !scope.includes(f.repository)}<span class="ml-2 font-sans text-xs font-normal text-text-3" data-tip={t('settings.scope.outsideTip')} data-testid="follow-outside">{t('settings.scope.outside')}</span>{/if}</span>
				<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="radiogroup" aria-label={t('settings.inbox.follows.levelLabel', { repo: f.repository })}>
					{#each LEVELS as level (level.value)}
						<button
							type="button"
							role="radio"
							aria-checked={f.level === level.value}
							class="inline-flex h-[22px] items-center rounded-md border px-2 text-xs {f.level === level.value ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}"
							data-tip={t('settings.inbox.follows.levelTip', { label: level.label, tip: lowerFirst(level.tip) })}
							onclick={() => follow(f.repository, level.value)}
							data-testid="follow-level"
							data-level={level.value}>{level.label}</button
						>
					{/each}
				</div>
				<button type="button" class="inline-flex size-6 items-center justify-center rounded-md text-text-3 hover:bg-hover hover:text-err" aria-label={t('settings.inbox.follows.unfollow', { repo: f.repository })} data-tip={t('settings.inbox.follows.unfollow', { repo: f.repository })} onclick={() => follow(f.repository, null)} data-testid="follow-remove"
					><X size={14} strokeWidth={1.75} /></button
				>
			</div>
		{:else}
			<p class="border-b border-border px-[18px] py-3 text-[12.5px] text-text-3" data-testid="follows-empty">{t('settings.inbox.follows.empty')}</p>
		{/each}
		<form class="flex flex-wrap items-center gap-2 px-[18px] py-2.5" onsubmit={addRepo}>
			<input bind:value={newRepo} placeholder={t('settings.inbox.follows.repoPlaceholder')} aria-label={t('settings.inbox.follows.repoLabel')} class="{field} num w-[260px]" data-testid="follow-new" />
			<button type="submit" class="inline-flex h-[30px] items-center gap-1.5 rounded-md border border-border-strong px-2.5 text-[12.5px] font-medium hover:bg-hover" data-tip={t('settings.inbox.follows.followTip')} data-testid="follow-add"
				><Plus size={13} strokeWidth={2} aria-hidden="true" />{t('settings.inbox.follows.follow')}</button
			>
			<span class="text-[11.5px] text-text-3">{t('settings.inbox.follows.alwaysArrive')}</span>
		</form>
	</section>

	<section class={card} data-testid="inbox-show-settings">
		<div class={cardHeader}><h2 class="text-sm font-semibold">{t('settings.inbox.show.title')}</h2></div>
		<label class="flex items-start gap-2.5 px-[18px] py-3.5 text-[13px]">
			<input type="checkbox" class="mt-0.5" checked={preferences.value.hideOthersDrafts} onchange={(e) => setHideOthersDrafts(e.currentTarget.checked)} data-testid="pref-hide-others-drafts" />
			<span>
				{t('settings.inbox.show.hideOthersDrafts')}
				<span class="block text-[12px] text-text-3">{t('settings.inbox.show.hideOthersDraftsHelp')}</span>
			</span>
		</label>
		<label class="flex items-start gap-2.5 border-t border-border px-[18px] py-3.5 text-[13px]">
			<input type="checkbox" class="mt-0.5" checked={preferences.value.notifyUrgent} onchange={(e) => setNotifyUrgent(e.currentTarget.checked)} data-testid="pref-notify-urgent" />
			<span>
				{t('settings.inbox.show.notifyUrgent')}
				<span class="block text-[12px] text-text-3">{t('settings.inbox.show.notifyUrgentHelp')}</span>
			</span>
		</label>
		<label class="flex items-start gap-2.5 border-t border-border px-[18px] py-3.5 text-[13px]">
			<input type="checkbox" class="mt-0.5" checked={preferences.value.notifyDescriptions} onchange={(e) => setNotifyDescriptions(e.currentTarget.checked)} data-testid="pref-notify-descriptions" />
			<span>
				{t('settings.inbox.show.notifyDescriptions')}
				<span class="block text-[12px] text-text-3">{t('settings.inbox.show.notifyDescriptionsHelp')}</span>
			</span>
		</label>
	</section>

	<section class={card} data-testid="searches-settings">
		<div class={cardHeader}>
			<h2 class="text-sm font-semibold">{t('settings.inbox.searches.title')}</h2>
			<p class="mt-0.5 text-[12.5px] text-text-2">{t('settings.inbox.searches.help')}</p>
		</div>
		{#each searches as s (s.id)}
			<div class="flex items-center gap-3 border-b border-border px-[18px] py-[11px]" data-testid="search-row" data-search-id={s.id}>
				<Bookmark size={15} strokeWidth={1.75} class="flex-none text-text-2" aria-hidden="true" />
				<span class="flex min-w-0 flex-1 flex-col">
					<span class="truncate text-[13px] font-medium" data-testid="search-row-name">{s.name}</span>
					<span class="num truncate text-[11.5px] text-text-3">{s.query}</span>
				</span>
				<button
					type="button"
					class="inline-flex size-[26px] items-center justify-center rounded-md text-text-2 hover:bg-hover hover:text-text"
					aria-label={t('settings.inbox.searches.edit', { name: s.name })}
					data-tip={t('settings.inbox.searches.edit', { name: s.name })}
					onclick={() => {
						form = { id: s.id, name: s.name, query: s.query };
						scheduleCheck();
					}}
					data-testid="search-edit"><Pencil size={14} strokeWidth={1.75} /></button
				>
				<button type="button" class="inline-flex size-[26px] items-center justify-center rounded-md text-text-2 hover:bg-hover hover:text-err" aria-label={t('settings.inbox.searches.remove', { name: s.name })} data-tip={t('settings.inbox.searches.remove', { name: s.name })} onclick={() => removeSearch(s)} data-testid="search-remove"
					><Trash2 size={14} strokeWidth={1.75} /></button
				>
			</div>
		{/each}
		<form class="flex flex-col gap-2.5 px-[18px] py-3.5" onsubmit={saveSearch} data-testid="search-form">
			<span class="text-xs font-semibold text-text-2">{t(form.id === null ? 'settings.inbox.searches.new' : 'settings.inbox.searches.editing')}</span>
			<input
				bind:value={form.query}
				oninput={scheduleCheck}
				placeholder={t('settings.inbox.searches.queryPlaceholder')}
				aria-label={t('settings.inbox.searches.queryLabel')}
				class="{field} num w-full"
				data-testid="search-query"
			/>
			<div class="flex flex-wrap items-center gap-2.5">
				<input bind:value={form.name} placeholder={t('settings.inbox.searches.namePlaceholder')} aria-label={t('settings.inbox.searches.nameLabel')} class="{field} w-[260px]" data-testid="search-name" />
				{#if check.state === 'checking'}<span class="text-xs text-text-3">{t('settings.inbox.searches.checking')}</span>
				{:else if check.state === 'ok'}<span class="inline-flex items-center gap-1 text-xs text-ok" data-testid="search-check"><CircleCheck size={13} strokeWidth={1.75} aria-hidden="true" />{t('settings.inbox.searches.validBefore')}<strong class="num">{check.total}</strong>{t('settings.inbox.searches.validAfter', { count: check.total })}</span>
				{:else if check.state === 'error'}<span class="text-xs text-err" data-testid="search-check-error">{check.message}</span>{/if}
				<span class="flex-1"></span>
				{#if form.id !== null}
					<button type="button" class="text-xs text-text-3 hover:text-text" data-tip={t('settings.inbox.searches.cancelTip')} onclick={() => ((form = { id: null, name: '', query: '' }), (check = { state: 'idle' }))}>{t('common.cancel')}</button>
				{/if}
				<button type="submit" class="nx-btn nx-btn-primary" disabled={form.name.trim() === '' || form.query.trim() === ''} data-tip={t('settings.inbox.searches.saveTip')} data-testid="search-save"
					><Bookmark size={14} strokeWidth={1.75} aria-hidden="true" />{t('settings.inbox.searches.save')}</button
				>
			</div>
		</form>
	</section>
	{#if error !== null}<p class="mt-2 text-xs text-err" role="alert" data-testid="github-inbox-settings-error">{error}</p>{/if}
</div>
