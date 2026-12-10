<script lang="ts">
	import { onMount } from 'svelte';
	import type { AppError } from '#core/shared/errors';
	import type { GitHubConnection } from '#core/application/github/github-connection';
	import { nexus } from '../../ui/nexus';
	import { errorMessage } from '../../ui/error-message';
	import GitHubProjects from '../../ui/components/GitHubProjects.svelte';
	import Kbd from '../../ui/components/Kbd.svelte';
	import PreferencesSettings from '../../ui/components/PreferencesSettings.svelte';
	import ResetData from '../../ui/components/ResetData.svelte';
	import DensitySettings from '../../ui/components/DensitySettings.svelte';
	import GitHubInboxSettings from '../../ui/components/GitHubInboxSettings.svelte';
	import { setTheme, theme } from '../../ui/theme.svelte';
	import type { ThemePreference } from '#core/application/ports/appearance-settings';

	const THEMES: { value: ThemePreference; label: string }[] = [
		{ value: 'system', label: 'Sistema' },
		{ value: 'light', label: 'Claro' },
		{ value: 'dark', label: 'Oscuro' }
	];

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

<main class="mx-auto max-w-[760px] px-8 pt-6 pb-12">
	<div class="flex items-center gap-3">
		<h1 class="text-xl font-semibold tracking-[-0.015em]">Ajustes</h1>
		<span class="inline-flex items-center gap-1.5 text-xs text-text-3"><Kbd keys={['Ctrl', ',']} /> para abrir</span>
	</div>

	<section class="mt-6 rounded-lg border border-border bg-surface p-5" data-testid="appearance-settings">
		<h2 class="text-[13.5px] font-semibold">Apariencia</h2>
		<p class="mt-1 text-xs text-text-3">«Sistema» sigue el tema claro u oscuro del sistema operativo.</p>
		<div class="mt-3 inline-flex rounded-md border border-border-strong p-0.5" role="group" aria-label="Tema">
			{#each THEMES as option (option.value)}
				<button data-tip={option.value === 'system' ? 'Seguir el tema claro u oscuro del sistema' : option.value === 'light' ? 'Usar siempre el tema claro' : 'Usar siempre el tema oscuro'}
					type="button"
					class="h-6 rounded-[5px] px-3 text-[12.5px] {theme.preference === option.value ? 'bg-active font-medium text-text' : 'text-text-2 hover:text-text'}"
					aria-pressed={theme.preference === option.value}
					onclick={() => setTheme(option.value)}
					data-testid="theme-{option.value}">{option.label}</button
				>
			{/each}
		</div>
		<DensitySettings />
	</section>

	<PreferencesSettings />

	<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="github-settings">
		<h2 class="text-[13.5px] font-semibold">Cuenta de GitHub</h2>

		{#if connection === null}
			<div class="mt-4 flex items-center gap-3" data-testid="settings-loading">
				<div class="nx-skeleton size-8 rounded-full"></div>
				<div class="flex flex-1 flex-col gap-1.5"><div class="nx-skeleton h-3.5 w-40"></div><div class="nx-skeleton h-3 w-64"></div></div>
			</div>
		{:else if connection.status === 'connected'}
			<p class="mt-4 text-sm" data-testid="github-account">
				Conectado como <span class="text-text">@{connection.account.login}</span>
				{#if connection.account.name !== null}<span class="text-text-3">({connection.account.name})</span>{/if}
			</p>
			<button data-tip="Desconectar la cuenta: borra el token del llavero. Las tareas importadas se quedan"
				type="button"
				class="mt-4 rounded border border-border-strong px-3 py-1.5 text-xs hover:border-border-strong disabled:opacity-50"
				onclick={disconnect}
				disabled={busy}
				data-testid="github-disconnect">Desconectar</button
			>
			<GitHubProjects />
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
					class="flex-1 rounded border border-border-strong bg-elevated px-3 py-1.5 text-sm text-text outline-none focus:border-border-strong"
					bind:value={token}
					data-testid="github-token-input"
				/>
				<button data-tip="Comprobar el token con GitHub y guardarlo en el llavero del sistema"
					type="submit"
					class="rounded bg-accent-solid px-3 py-1.5 text-xs font-semibold text-on-accent disabled:opacity-50"
					disabled={busy}
					data-testid="github-connect">{busy ? 'Conectando…' : 'Conectar'}</button
				>
			</form>
		{/if}

		{#if error !== null}
			<p class="mt-4 text-xs text-err" role="alert" data-testid="github-error">{error}</p>
		{/if}
	</section>

	{#if connection?.status === 'connected'}
		<h2 class="mt-8 text-[15px] font-semibold">Inbox de GitHub</h2>
		<p class="mt-0.5 text-[12.5px] text-text-3">Qué sigues y tus búsquedas guardadas.</p>
		<GitHubInboxSettings />
	{/if}

	<ResetData />
</main>
