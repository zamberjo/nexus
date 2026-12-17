<script lang="ts">
	import { page } from '$app/state';
	import { KanbanSquare, Monitor, Moon, Sun } from '@lucide/svelte';
	import type { GitHubConnection } from '#core/application/github/github-connection';
	import type { ThemePreference } from '#core/application/ports/appearance-settings';
	import { nexus } from '../../../ui/nexus';
	import { settingsSection } from '../../../ui/settings-sections';
	import { setTheme, theme } from '../../../ui/theme.svelte';
	import GitHubAccountSettings from '../../../ui/components/GitHubAccountSettings.svelte';
	import GitHubProjects from '../../../ui/components/GitHubProjects.svelte';
	import PreferencesSettings from '../../../ui/components/PreferencesSettings.svelte';
	import ResetData from '../../../ui/components/ResetData.svelte';
	import DensitySettings from '../../../ui/components/DensitySettings.svelte';
	import GitHubInboxSettings from '../../../ui/components/GitHubInboxSettings.svelte';

	const section = $derived(settingsSection(page.params.section));

	const THEMES: { value: ThemePreference; label: string; hint: string; icon: typeof Sun }[] = [
		{ value: 'system', label: 'Sistema', hint: 'Cambia con el escritorio', icon: Monitor },
		{ value: 'light', label: 'Claro', hint: 'Fondo cálido, texto oscuro', icon: Sun },
		{ value: 'dark', label: 'Oscuro', hint: 'Menos brillo de noche', icon: Moon }
	];

	/** Projects e Inbox necesitan la cuenta conectada. */
	let connection = $state<GitHubConnection | null>(null);
	$effect(() => {
		void page.params.section;
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const state = await app.value.github.connection.execute();
			if (state.isOk()) connection = state.value;
		})();
	});
</script>

{#snippet needsAccount(what: string)}
	<section class="mt-5 flex flex-col items-center gap-2.5 rounded-lg border border-border bg-surface px-6 py-10 text-center" data-testid="settings-needs-account">
		<span class="inline-flex size-11 items-center justify-center rounded-[10px] bg-hover text-text-2"><KanbanSquare size={22} strokeWidth={1.75} aria-hidden="true" /></span>
		<p class="text-sm font-semibold">Sin cuenta de GitHub</p>
		<p class="max-w-[420px] text-[12.5px] leading-normal text-text-2">Conecta tu cuenta de GitHub para {what}. Mientras tanto puedes usar tareas locales.</p>
		<a href="/settings/cuenta" class="nx-btn nx-btn-primary mt-1" data-tip="Ir a «Cuenta de GitHub» para pegar un token (3)">Conectar GitHub</a>
	</section>
{/snippet}

{#if section === null}
	<p class="text-[13px] text-text-2" data-testid="settings-unknown">Esa sección de Ajustes no existe.</p>
{:else}
	<header class="flex flex-col gap-0.5" data-testid="settings-section" data-section={section.id}>
		<h2 class="text-lg font-semibold tracking-[-0.01em]" data-testid="settings-title">{section.title}</h2>
		<p class="text-[12.5px] text-text-2">{section.subtitle}</p>
	</header>

	{#if section.id === 'apariencia'}
		<section class="mt-5 rounded-lg border border-border bg-surface p-5" data-testid="appearance-settings">
			<h3 class="text-[13.5px] font-semibold">Tema</h3>
			<p class="mt-1 text-xs text-text-3">«Sistema» sigue el tema claro u oscuro del sistema operativo.</p>
			<div class="mt-3 grid grid-cols-3 gap-3" role="group" aria-label="Tema">
				{#each THEMES as option (option.value)}
					{@const chosen = theme.preference === option.value}
					<button
						data-tip={option.value === 'system' ? 'Seguir el tema claro u oscuro del sistema' : option.value === 'light' ? 'Usar siempre el tema claro' : 'Usar siempre el tema oscuro'}
						type="button"
						aria-pressed={chosen}
						class="flex flex-col items-start gap-1 rounded-lg border p-3 text-left {chosen ? 'border-accent-solid bg-accent-bg' : 'border-border-strong hover:bg-hover'}"
						onclick={() => setTheme(option.value)}
						data-testid="theme-{option.value}"
						><span class="flex items-center gap-1.5 text-[13px] font-medium"><option.icon size={14} strokeWidth={1.75} aria-hidden="true" />{option.label}</span><span class="text-xs text-text-3">{option.hint}</span></button
					>
				{/each}
			</div>
			<DensitySettings />
		</section>
	{:else if section.id === 'preferencias'}
		<PreferencesSettings />
	{:else if section.id === 'cuenta'}
		<GitHubAccountSettings />
	{:else if section.id === 'projects'}
		{#if connection?.status === 'connected'}
			<GitHubProjects />
		{:else if connection !== null}
			{@render needsAccount('elegir los Projects cuyas tareas quieres ver en Nexus')}
		{/if}
	{:else if section.id === 'inbox'}
		{#if connection?.status === 'connected'}
			<GitHubInboxSettings />
		{:else if connection !== null}
			{@render needsAccount('ver tu Inbox, seguir repos y guardar búsquedas')}
		{/if}
	{:else if section.id === 'datos'}
		<ResetData />
	{/if}
{/if}
