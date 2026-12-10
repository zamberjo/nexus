<script lang="ts">
	import type { Density } from '#core/application/ports/user-preferences';
	import { preferences, updatePreferences } from '../preferences.svelte';
	import Kbd from './Kbd.svelte';

	/**
	 * Densidad de las listas en Ajustes: elegir una tarjeta la aplica a todas
	 * (y olvida la de cada lista); «Recordar la densidad por vista» deja que Hoy,
	 * la Bandeja y el Inbox guarden la suya desde su selector o con V D.
	 */
	const CARDS: readonly { value: Density; name: string; text: string; data: string; rows: number }[] = [
		{ value: 'compact', name: 'Compacta', text: 'Una línea por tarea. Cabe más en pantalla: ideal para repasar y reordenar.', data: 'fila 44 px · ~17 tareas visibles', rows: 5 },
		{ value: 'comfortable', name: 'Cómoda', text: 'Dos líneas con repo, etiquetas, PR y checks. Estimación y tiempo con más peso.', data: 'fila 64 px · ~12 tareas visibles', rows: 4 }
	];
	const p = $derived(preferences.value);
	const hasOwn = $derived(Object.keys(p.viewDensities).length > 0);
</script>

<div class="mt-5 border-t border-border pt-4" data-testid="density-settings">
	<h3 class="text-[13px] font-semibold">Densidad de las listas</h3>
	<p class="mt-1 text-xs text-text-3">Afecta a Hoy, la Bandeja y el Inbox. También puedes cambiarla desde la propia vista.</p>
	<div class="mt-3 flex gap-3" role="radiogroup" aria-label="Densidad de las listas">
		{#each CARDS as card (card.value)}
			{@const chosen = p.density === card.value}
			<button
				type="button"
				role="radio"
				aria-checked={chosen}
				class="flex flex-1 flex-col gap-2.5 rounded-lg text-left {chosen ? 'border-2 border-accent-solid bg-accent-bg p-3' : 'border border-border-strong bg-surface p-[13px] hover:bg-hover'}"
				data-tip="Usar la densidad {card.name.toLowerCase()} en todas las listas"
				onclick={() => void updatePreferences({ density: card.value, viewDensities: {} })}
				data-testid="density-card-{card.value}"
				data-chosen={chosen}
			>
				<span class="flex items-center gap-2">
					<span class="inline-flex size-4 items-center justify-center rounded-full border-[1.5px] {chosen ? 'border-accent-solid' : 'border-border-strong'}"
						>{#if chosen}<span class="size-2 rounded-full bg-accent-solid"></span>{/if}</span
					>
					<span class="text-[13.5px] font-semibold">{card.name}</span>
					<span class="flex-1"></span>
					<Kbd keys={['V', 'D']} />
				</span>
				<span class="flex flex-col gap-1 rounded-md border border-border bg-bg p-2" aria-hidden="true">
					{#each Array.from({ length: card.rows }, (_, i) => i) as i (i)}
						{#if card.value === 'compact'}
							<span class="flex h-5 items-center gap-2"><span class="size-2.5 rounded-sm bg-hover"></span><span class="h-[5px] flex-1 rounded-sm bg-hover"></span></span>
						{:else}
							<span class="flex h-[34px] flex-col justify-center gap-1.5"><span class="h-[5px] w-3/4 rounded-sm bg-hover"></span><span class="h-1 w-1/2 rounded-sm bg-hover"></span></span>
						{/if}
					{/each}
				</span>
				<span class="text-xs text-text-2">{card.text}</span>
				<span class="num text-[11px] text-text-3">{card.data}</span>
			</button>
		{/each}
	</div>
	<div class="mt-3 flex items-center gap-3">
		<button
			type="button"
			role="switch"
			aria-checked={p.densityPerView}
			aria-label="Recordar la densidad por vista"
			class="inline-flex h-[18px] w-8 flex-none rounded-full p-0.5 {p.densityPerView ? 'justify-end bg-accent-solid' : 'justify-start bg-border-strong'}"
			data-tip={p.densityPerView ? 'Dejar de recordar la densidad de cada lista: todas usarán la elegida arriba' : 'Que cada lista recuerde su densidad al cambiarla desde ella'}
			onclick={() => void updatePreferences({ densityPerView: !p.densityPerView })}
			data-testid="density-per-view"><span class="size-3.5 rounded-full bg-white"></span></button
		>
		<span class="flex flex-col">
			<span class="text-[13px] font-medium">Recordar la densidad por vista</span>
			<span class="text-xs text-text-3">Hoy, Bandeja e Inbox pueden tener cada una la suya.</span>
		</span>
		<span class="flex-1"></span>
		<button
			type="button"
			class="h-6 rounded-md px-2 text-xs font-medium text-text-2 hover:bg-hover hover:text-text disabled:opacity-40"
			data-tip="Olvidar la densidad de cada lista y usar en todas la elegida arriba"
			disabled={!hasOwn}
			onclick={() => void updatePreferences({ viewDensities: {} })}
			data-testid="density-reset">Restablecer</button
		>
	</div>
	<p class="mt-3 flex items-center justify-between text-[12.5px] text-text-2">Atajo para alternar en cualquier lista <Kbd keys={['V', 'D']} /></p>
</div>
