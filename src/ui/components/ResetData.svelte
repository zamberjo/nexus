<script lang="ts">
	import { TriangleAlert } from '@lucide/svelte';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';

	/**
	 * Borrar todo lo guardado en este equipo. Pide escribir BORRAR para que no
	 * se haga por un clic sin querer; al acabar recarga la app, que arranca
	 * como recién instalada.
	 */
	const WORD = 'BORRAR';
	let open = $state(false);
	let typed = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	async function reset(event: SubmitEvent) {
		event.preventDefault();
		if (typed.trim() !== WORD || busy) return;
		busy = true;
		const app = await nexus();
		const result = app.isErr() ? app : await app.value.resetAllData.execute();
		if (result.isErr()) {
			busy = false;
			error = errorMessage(result.error);
			return;
		}
		try {
			localStorage.clear();
		} catch {
			// Sin localStorage no hay nada que borrar.
		}
		location.replace('/');
	}
</script>

<section class="mt-4 rounded-lg border border-err/30 bg-surface p-5" data-testid="reset-settings">
	<h2 class="text-[13.5px] font-semibold">Borrar todos los datos</h2>
	<p class="mt-1 text-[12.5px] text-text-2">
		Borra de este equipo las tareas, el tiempo imputado, los planes, los Projects configurados, las vistas guardadas y las preferencias, y quita el token de GitHub
		del llavero. Lo que ya está en GitHub no se toca. No se puede deshacer.
	</p>
	{#if !open}
		<button data-tip="Pide confirmación para borrar todos los datos de este equipo"
			type="button"
			class="mt-3 inline-flex h-8 items-center gap-1.5 rounded-md border border-err/40 px-3 text-[12.5px] font-medium text-err hover:bg-err-bg"
			onclick={() => {
				open = true;
				typed = '';
				error = null;
			}}
			data-testid="reset-open"><TriangleAlert size={14} aria-hidden="true" />Borrar todos los datos…</button
		>
	{:else}
		<form class="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-err-bg p-3 text-[12.5px]" onsubmit={reset} data-testid="reset-dialog">
			<label for="reset-confirm-input" class="text-err">Escribe <span class="num font-semibold">{WORD}</span> para confirmar:</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				id="reset-confirm-input"
				class="num h-8 w-32 rounded-md border border-err/40 bg-surface px-2 text-text"
				bind:value={typed}
				autocomplete="off"
				autofocus
				data-testid="reset-confirm-input"
			/>
			<button data-tip="Borrar todo y reiniciar la app; no se puede deshacer"
				type="submit"
				class="h-8 rounded-md bg-err px-3 font-medium text-on-accent disabled:opacity-40"
				disabled={typed.trim() !== WORD || busy}
				data-testid="reset-confirm">{busy ? 'Borrando…' : 'Borrar todo'}</button
			>
			<button data-tip="No borrar nada" type="button" class="h-8 rounded-md px-3 text-text-2 hover:text-text" onclick={() => (open = false)} data-testid="reset-cancel">Cancelar</button>
		</form>
	{/if}
	{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="reset-error">{error}</p>{/if}
</section>
