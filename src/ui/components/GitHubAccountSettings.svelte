<script lang="ts">
	// Conexión con GitHub: el token va al llavero del sistema, nunca a SQLite.
	import { onMount } from 'svelte';
	import type { AppError } from '#core/shared/errors';
	import type { GitHubConnection } from '#core/application/github/github-connection';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import Avatar from './Avatar.svelte';

	let connection = $state<GitHubConnection | null>(null);
	let token = $state('');
	let busy = $state(false);
	let error = $state<string | null>(null);

	const fail = (e: AppError) => {
		error = errorMessage(e);
	};

	async function load() {
		const app = await nexus();
		if (app.isErr()) return fail(app.error);
		const state = await app.value.github.connection.execute();
		state.match({
			ok: (s) => {
				connection = s;
			},
			err: fail
		});
	}

	async function connect(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = null;
		const app = await nexus();
		if (app.isErr()) {
			busy = false;
			return fail(app.error);
		}
		const result = await app.value.github.connect.execute(token);
		busy = false;
		result.match({
			ok: (account) => {
				token = '';
				connection = { status: 'connected', account };
			},
			err: fail
		});
	}

	async function disconnect() {
		busy = true;
		error = null;
		const app = await nexus();
		const result = app.isErr() ? app : await app.value.github.disconnect.execute();
		busy = false;
		result.match({
			ok: () => {
				connection = { status: 'disconnected' };
			},
			err: fail
		});
	}

	onMount(load);
</script>

<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="github-settings">
	<h2 class="text-[13.5px] font-semibold">Conexión</h2>

	{#if connection === null}
		<div class="mt-4 flex items-center gap-3" data-testid="settings-loading">
			<div class="nx-skeleton size-8 rounded-full"></div>
			<div class="flex flex-1 flex-col gap-1.5"><div class="nx-skeleton h-3.5 w-40"></div><div class="nx-skeleton h-3 w-64"></div></div>
		</div>
	{:else if connection.status === 'connected'}
		<div class="mt-4 flex flex-wrap items-center gap-3">
			<Avatar login={connection.account.login} size={36} />
			<div class="flex min-w-0 flex-1 flex-col gap-0.5">
				<p class="text-sm" data-testid="github-account">
					Conectado como <span class="font-semibold text-text">@{connection.account.login}</span>
					{#if connection.account.name !== null}<span class="text-text-3">({connection.account.name})</span>{/if}
				</p>
				<p class="text-xs text-text-3">Con un token personal guardado en el llavero del sistema.</p>
			</div>
			<button
				data-tip="Desconectar la cuenta: borra el token del llavero. Las tareas importadas se quedan"
				type="button"
				class="nx-btn nx-btn-danger"
				onclick={disconnect}
				disabled={busy}
				data-testid="github-disconnect">Desconectar</button
			>
		</div>
		<a href="/settings/projects" class="nx-btn nx-btn-secondary mt-4" data-tip="Elegir los Projects de GitHub que sigue Nexus (4)" data-testid="github-next-projects">Gestionar los Projects <span aria-hidden="true">→</span></a>
	{:else}
		<p class="mt-4 text-xs text-text-3">
			Pega un token personal de GitHub. Se guarda en el llavero del sistema, nunca en la base de datos de Nexus.
		</p>
		<form class="mt-4 flex gap-2" onsubmit={connect}>
			<input
				type="password"
				autocomplete="off"
				spellcheck="false"
				placeholder="ghp_…"
				class="nx-field flex-1"
				bind:value={token}
				data-testid="github-token-input"
			/>
			<button data-tip="Comprobar el token con GitHub y guardarlo en el llavero del sistema"
				type="submit"
				class="nx-btn nx-btn-primary"
				disabled={busy}
				data-testid="github-connect">{busy ? 'Conectando…' : 'Conectar'}</button
			>
		</form>
	{/if}

	{#if error !== null}
		<p class="mt-4 text-xs text-err" role="alert" data-testid="github-error">{error}</p>
	{/if}
</section>

