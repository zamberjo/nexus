<script lang="ts">
	import { Bookmark, CircleCheck, Folder, Pencil, Plus, Trash2, X } from '@lucide/svelte';
	import type { FollowLevel, FollowedRepository, SavedSearch } from '#core/application/ports/github-inbox';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { dataVersion, notifyDataChanged } from '../data-version.svelte';
	import { refreshGitHubInbox } from '../github-inbox.svelte';

	/**
	 * Ajustes del Inbox de GitHub: qué repos sigues y cuánto ruido quieres de
	 * cada uno, y las búsquedas guardadas (un filtro de GitHub con nombre).
	 */
	const LEVELS: readonly { value: FollowLevel; label: string; tip: string }[] = [
		{ value: 'silent', label: 'Silencio', tip: 'Solo si te mencionan o te piden review' },
		{ value: 'releases', label: 'Releases', tip: 'Además, las releases publicadas' },
		{ value: 'prs', label: 'PRs y releases', tip: 'Además, las PRs nuevas y fusionadas' },
		{ value: 'all', label: 'Todo', tip: 'Además, las issues nuevas' }
	];

	const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

	let follows = $state<readonly FollowedRepository[]>([]);
	let searches = $state<readonly SavedSearch[]>([]);
	let newRepo = $state('');
	let error = $state<string | null>(null);
	/** Formulario de búsqueda: `id` null es una nueva. */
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

	async function addRepo(event: SubmitEvent) {
		event.preventDefault();
		if (await follow(newRepo, 'prs')) newRepo = '';
	}

	/** Valida la consulta contra GitHub mientras se escribe (con una pausa de medio segundo). */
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
	const field = 'h-[30px] rounded-md border border-border-strong bg-surface px-2 text-[12.5px] text-text focus:border-accent-solid';
</script>

<div id="github-inbox" data-testid="github-inbox-settings">
	<section class={card} data-testid="follows-settings">
		<div class={cardHeader}>
			<h2 class="text-sm font-semibold">Repositorios que sigues</h2>
			<p class="mt-0.5 text-[12.5px] text-text-2">Elige repos y cuánto ruido quieres de cada uno en el Inbox de GitHub.</p>
		</div>
		<p class="flex flex-wrap gap-x-4 gap-y-1 border-b border-border bg-bg px-[18px] py-3 text-xs text-text-2">
			{#each LEVELS as level (level.value)}<span><strong class="font-semibold">{level.label}</strong> · {lowerFirst(level.tip)}</span>{/each}
		</p>
		{#each follows as f (f.repository)}
			<div class="flex items-center gap-3 border-b border-border px-[18px] py-[11px]" data-testid="follow-row" data-repo={f.repository}>
				<span class="inline-flex size-7 flex-none items-center justify-center rounded-md bg-hover"><Folder size={15} strokeWidth={1.75} aria-hidden="true" /></span>
				<span class="num min-w-0 flex-1 truncate text-[12.5px] font-semibold">{f.repository}</span>
				<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="radiogroup" aria-label="Ruido de {f.repository}">
					{#each LEVELS as level (level.value)}
						<button
							type="button"
							role="radio"
							aria-checked={f.level === level.value}
							class="inline-flex h-[22px] items-center rounded-md border px-2 text-xs {f.level === level.value ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}"
							data-tip="{level.label}: {lowerFirst(level.tip)}"
							onclick={() => follow(f.repository, level.value)}
							data-testid="follow-level"
							data-level={level.value}>{level.label}</button
						>
					{/each}
				</div>
				<button type="button" class="inline-flex size-6 items-center justify-center rounded-md text-text-3 hover:bg-hover hover:text-err" aria-label="Dejar de seguir {f.repository}" data-tip="Dejar de seguir {f.repository}" onclick={() => follow(f.repository, null)} data-testid="follow-remove"
					><X size={14} strokeWidth={1.75} /></button
				>
			</div>
		{:else}
			<p class="border-b border-border px-[18px] py-3 text-[12.5px] text-text-3" data-testid="follows-empty">No sigues ningún repo. Lo tuyo (menciones, reviews, tus PRs) llega igual.</p>
		{/each}
		<form class="flex flex-wrap items-center gap-2 px-[18px] py-2.5" onsubmit={addRepo}>
			<input bind:value={newRepo} placeholder="owner/repo" aria-label="Repo a seguir" class="{field} num w-[260px]" data-testid="follow-new" />
			<button type="submit" class="inline-flex h-[30px] items-center gap-1.5 rounded-md border border-border-strong px-2.5 text-[12.5px] font-medium hover:bg-hover" data-tip="Seguir el repo con «PRs y releases»" data-testid="follow-add"
				><Plus size={13} strokeWidth={2} aria-hidden="true" />Seguir</button
			>
			<span class="text-[11.5px] text-text-3">Las menciones y reviews tuyas siempre llegan, sea cual sea el nivel.</span>
		</form>
	</section>

	<section class={card} data-testid="searches-settings">
		<div class={cardHeader}>
			<h2 class="text-sm font-semibold">Búsquedas guardadas</h2>
			<p class="mt-0.5 text-[12.5px] text-text-2">Pega un filtro de GitHub y guárdalo como vista propia con nombre; sale en la barra lateral.</p>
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
					aria-label="Editar búsqueda {s.name}"
					data-tip="Editar búsqueda {s.name}"
					onclick={() => {
						form = { id: s.id, name: s.name, query: s.query };
						scheduleCheck();
					}}
					data-testid="search-edit"><Pencil size={14} strokeWidth={1.75} /></button
				>
				<button type="button" class="inline-flex size-[26px] items-center justify-center rounded-md text-text-2 hover:bg-hover hover:text-err" aria-label="Quitar búsqueda {s.name}" data-tip="Quitar búsqueda {s.name}" onclick={() => removeSearch(s)} data-testid="search-remove"
					><Trash2 size={14} strokeWidth={1.75} /></button
				>
			</div>
		{/each}
		<form class="flex flex-col gap-2.5 px-[18px] py-3.5" onsubmit={saveSearch} data-testid="search-form">
			<span class="text-xs font-semibold text-text-2">{form.id === null ? 'Nueva búsqueda' : 'Editar búsqueda'}</span>
			<input
				bind:value={form.query}
				oninput={scheduleCheck}
				placeholder="is:pr is:open review-requested:@me org:acme"
				aria-label="Consulta de GitHub"
				class="{field} num w-full"
				data-testid="search-query"
			/>
			<div class="flex flex-wrap items-center gap-2.5">
				<input bind:value={form.name} placeholder="Nombre" aria-label="Nombre de la búsqueda" class="{field} w-[260px]" data-testid="search-name" />
				{#if check.state === 'checking'}<span class="text-xs text-text-3">Comprobando en GitHub…</span>
				{:else if check.state === 'ok'}<span class="inline-flex items-center gap-1 text-xs text-ok" data-testid="search-check"><CircleCheck size={13} strokeWidth={1.75} aria-hidden="true" />Filtro válido · <strong class="num">{check.total}</strong> resultados ahora</span>
				{:else if check.state === 'error'}<span class="text-xs text-err" data-testid="search-check-error">{check.message}</span>{/if}
				<span class="flex-1"></span>
				{#if form.id !== null}
					<button type="button" class="text-xs text-text-3 hover:text-text" data-tip="Dejar de editar" onclick={() => ((form = { id: null, name: '', query: '' }), (check = { state: 'idle' }))}>Cancelar</button>
				{/if}
				<button type="submit" class="inline-flex h-7 items-center gap-1.5 rounded-md bg-accent-solid px-2.5 text-[13px] font-medium text-on-accent disabled:opacity-40" disabled={form.name.trim() === '' || form.query.trim() === ''} data-tip="Guardar la búsqueda con ese nombre" data-testid="search-save"
					><Bookmark size={14} strokeWidth={1.75} aria-hidden="true" />Guardar búsqueda</button
				>
			</div>
		</form>
	</section>
	{#if error !== null}<p class="mt-2 text-xs text-err" role="alert" data-testid="github-inbox-settings-error">{error}</p>{/if}
</div>
