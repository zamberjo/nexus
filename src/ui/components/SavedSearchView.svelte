<script lang="ts">
	import { goto } from '$app/navigation';
	import { ArrowUpRight, Bookmark, Pencil, Play, Search, Trash2 } from '@lucide/svelte';
	import type { SavedSearch } from '#core/application/ports/github-inbox';
	import type { InboxItem } from '#core/application/github-inbox/inbox-items';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { notifyDataChanged } from '../data-version.svelte';
	import { actionFor } from '../shortcuts';
	import { showToast } from '../toasts.svelte';
	import { age, refOf } from '../github-inbox-format';
	import Kbd from './Kbd.svelte';

	/**
	 * Una búsqueda guardada: su consulta de GitHub (se puede retocar y volver a
	 * ejecutar o guardar como otra) y los resultados en lista densa. j/k para
	 * moverse y o para abrir en GitHub.
	 */
	let { search }: { search: SavedSearch } = $props();

	let query = $state('');
	let result = $state<{ state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; total: number; items: readonly InboxItem[]; at: number }>({ state: 'loading' });
	let selected = $state(0);
	let saveName = $state<string | null>(null);

	$effect(() => {
		query = search.query;
		void run(search.query);
	});

	async function run(q: string) {
		result = { state: 'loading' };
		const app = await nexus();
		if (app.isErr()) return;
		const got = await app.value.inbox.searches.run.execute(q);
		result = got.isErr() ? { state: 'error', message: errorMessage(got.error) } : { state: 'ready', total: got.value.total, items: got.value.items, at: Date.now() };
		selected = 0;
	}

	async function saveAsNew(event: SubmitEvent) {
		event.preventDefault();
		if (saveName === null) return;
		const app = await nexus();
		if (app.isErr()) return;
		const saved = await app.value.inbox.searches.save.execute(null, saveName, query);
		if (saved.isErr()) {
			showToast({ kind: 'error', message: errorMessage(saved.error), action: null });
			return;
		}
		saveName = null;
		notifyDataChanged();
		void goto(`/github?search=${saved.value.id}`);
	}

	async function remove() {
		const app = await nexus();
		if (app.isErr()) return;
		const removed = await app.value.inbox.searches.remove.execute(search.id);
		if (removed.isErr()) return;
		showToast({ kind: 'info', message: `Búsqueda «${search.name}» quitada`, action: null });
		notifyDataChanged();
		void goto('/github');
	}

	async function open(item: InboxItem) {
		const app = await nexus();
		if (app.isErr()) return;
		const opened = await app.value.links.open.execute(item.url);
		if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
	}

	const items = $derived(result.state === 'ready' ? result.items : []);
	const SHORTCUTS: Record<string, () => void> = {
		j: () => (selected = Math.min(selected + 1, items.length - 1)),
		arrowdown: () => (selected = Math.min(selected + 1, items.length - 1)),
		k: () => (selected = Math.max(selected - 1, 0)),
		arrowup: () => (selected = Math.max(selected - 1, 0)),
		o: () => {
			const item = items[selected];
			if (item !== undefined) void open(item);
		}
	};

	function onKeydown(event: KeyboardEvent) {
		if (document.querySelector('[data-testid="palette"]') !== null) return;
		const action = actionFor(SHORTCUTS, event);
		if (action === null) return;
		event.preventDefault();
		action();
	}

	const button = 'inline-flex h-7 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 text-[13px] font-medium hover:bg-hover';
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex h-full flex-col" data-testid="gh-saved-search" data-search-id={search.id}>
	<header class="flex-none border-b border-border">
		<div class="flex items-center gap-3 px-5 pt-4 pb-2.5">
			<Bookmark size={20} strokeWidth={1.75} class="flex-none text-text-2" aria-hidden="true" />
			<div class="flex min-w-0 flex-1 flex-col gap-0.5">
				<h1 class="truncate text-xl font-semibold tracking-[-0.015em]" data-testid="gh-search-title">{search.name}</h1>
				<p class="text-xs text-text-3">Búsqueda guardada{result.state === 'ready' ? ' · actualizada ahora' : ''}</p>
			</div>
			{#if result.state === 'ready'}<span class="num rounded-full bg-accent-bg px-2 py-0.5 text-xs font-semibold text-accent" data-testid="gh-search-count">{result.total}</span>{/if}
			<a href="/settings#github-inbox" class={button} data-tip="Cambiar el nombre o la consulta en Ajustes" data-testid="gh-search-edit"><Pencil size={14} strokeWidth={1.75} aria-hidden="true" />Editar</a>
			<button type="button" class="inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[13px] text-text-2 hover:bg-hover hover:text-err" data-tip="Quitar esta búsqueda guardada (en GitHub no cambia nada)" onclick={remove} data-testid="gh-search-remove"
				><Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />Quitar</button
			>
		</div>
		<form
			class="flex flex-wrap items-center gap-2 px-5 pb-3.5"
			onsubmit={(e) => {
				e.preventDefault();
				void run(query);
			}}
		>
			<label class="flex h-8 min-w-[420px] flex-1 items-center gap-2 rounded-md border border-border-strong bg-surface px-2.5 focus-within:border-accent">
				<Search size={14} strokeWidth={1.75} class="text-text-3" aria-hidden="true" />
				<input bind:value={query} aria-label="Consulta de GitHub" class="num min-w-0 flex-1 bg-transparent text-[12.5px] outline-none" data-testid="gh-search-query" />
			</label>
			<button type="submit" class="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent-solid px-3 text-[13px] font-medium text-on-accent" data-tip="Ejecutar la consulta en GitHub (↵)" data-testid="gh-search-run"
				><Play size={14} strokeWidth={1.75} aria-hidden="true" />Ejecutar</button
			>
			<button type="button" class="{button} h-8" data-tip="Guardar la consulta escrita como otra búsqueda con nombre" onclick={() => (saveName = '')} data-testid="gh-search-save-new"
				><Bookmark size={14} strokeWidth={1.75} aria-hidden="true" />Guardar como vista nueva</button
			>
			<span class="w-full text-[11.5px] text-text-3">Sintaxis de búsqueda de GitHub · pega el filtro y pulsa Enter</span>
		</form>
		{#if saveName !== null}
			<form class="flex items-center gap-2 px-5 pb-3" onsubmit={saveAsNew}>
				<input bind:value={saveName} placeholder="Nombre de la búsqueda" aria-label="Nombre de la búsqueda nueva" class="h-7 w-[260px] rounded-md border border-border-strong bg-surface px-2 text-[12.5px]" data-testid="gh-search-new-name" />
				<button type="submit" class="{button} border-transparent bg-accent-solid text-on-accent" data-tip="Guardar la búsqueda" data-testid="gh-search-new-save">Guardar</button>
				<button type="button" class="text-xs text-text-3 hover:text-text" data-tip="No guardar" onclick={() => (saveName = null)}>Cancelar</button>
			</form>
		{/if}
	</header>

	<div class="min-h-0 flex-1 overflow-auto">
		{#if result.state === 'loading'}
			<div class="flex flex-col" data-testid="gh-search-loading">
				{#each [0, 1, 2, 3] as i (i)}<div class="flex h-[34px] items-center gap-3 border-b border-border px-5"><div class="nx-skeleton h-3 w-28"></div><div class="nx-skeleton h-3" style="width: {[52, 64, 44, 58][i]}%"></div></div>{/each}
			</div>
		{:else if result.state === 'error'}
			<p class="m-5 rounded-lg bg-err-bg px-3.5 py-2.5 text-[12.5px] text-err" role="alert" data-testid="gh-search-error">No se pudo ejecutar la búsqueda: {result.message}</p>
		{:else}
			<ul>
				{#each result.items as item, i (item.key)}
					<li
						class="group flex h-[34px] items-center gap-2.5 border-b border-border pr-2.5 pl-5 {i === selected ? 'bg-active shadow-[inset_0_0_0_2px_var(--nx-accent-solid)]' : 'hover:bg-hover'}"
						data-testid="gh-search-row"
						data-key={item.key}
						data-selected={i === selected}
					>
						<span class="num w-32 flex-none truncate text-[11.5px] text-text-3">{refOf(item)}</span>
						<span class="min-w-0 flex-1 truncate text-[13px]" data-testid="gh-search-row-title">{item.title}</span>
						<span class="inline-flex h-[18px] flex-none items-center rounded-sm bg-hover px-1.5 font-mono text-[10.5px] text-text-2">{item.kind === 'issue' ? 'Issue' : 'PR'}</span>
						<span class="w-36 flex-none truncate text-right text-[11.5px] text-text-3">{item.actor === null ? '' : `@${item.actor} · `}{age(item.atEpochMs, Date.now())}</span>
						<button type="button" class="inline-flex size-[26px] flex-none items-center justify-center rounded-md text-text-2 hover:bg-hover hover:text-text" aria-label="Abrir en GitHub (o)" data-tip="Abrir en GitHub (o)" onclick={() => open(item)} data-testid="gh-search-open"
							><ArrowUpRight size={15} strokeWidth={1.75} /></button
						>
					</li>
				{/each}
			</ul>
			<p class="p-5 text-center text-xs text-text-3" data-testid="gh-search-end">Fin de los resultados · {result.items.length} de {result.total}</p>
		{/if}
	</div>

	<footer class="flex h-[34px] flex-none items-center gap-4 border-t border-border bg-surface px-5 text-xs text-text-3">
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['j', 'k']} /> mover</span>
		<span class="inline-flex items-center gap-1.5"><Kbd keys={['o']} /> abrir en GitHub</span>
	</footer>
</div>
