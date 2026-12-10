<script lang="ts">
	import type { Density, DensityView } from '#core/application/ports/user-preferences';
	import { densityOf, setDensity } from '../density.svelte';

	/** Selector «Compacta / Cómoda» de una lista. */
	let { view, hint = false }: { view: DensityView; /** Enseñar la pista «V D». */ hint?: boolean } = $props();
	const current = $derived(densityOf(view));
	const OPTIONS: readonly { value: Density; label: string; tip: string; path: string }[] = [
		{ value: 'compact', label: 'Compacta', tip: 'Una línea por tarea; cabe más en pantalla (V D)', path: 'M4 5h16M4 9.5h16M4 14h16M4 18.5h16' },
		{ value: 'comfortable', label: 'Cómoda', tip: 'Dos líneas con repo, etiquetas, PR y checks (V D)', path: 'M4 6h16M4 10h10M4 15h16M4 19h10' }
	];
</script>

<div class="inline-flex flex-none gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="radiogroup" aria-label="Densidad de la lista" data-testid="density-toggle" data-density={current}>
	{#each OPTIONS as option (option.value)}
		<button
			type="button"
			role="radio"
			aria-checked={current === option.value}
			class="inline-flex h-[22px] items-center gap-1.5 rounded-md border px-2 text-[12.5px] leading-none {current === option.value
				? 'border-border-strong bg-elevated font-medium text-text'
				: 'border-transparent text-text-2 hover:text-text'}"
			data-tip={option.tip}
			onclick={() => void setDensity(view, option.value)}
			data-testid="density-{option.value}"
			><svg class="size-3.5 {current === option.value ? 'text-accent' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d={option.path} /></svg
			>{option.label}{#if hint && option.value === 'compact'}<span class="num ml-px text-[10px] text-text-3">V D</span>{/if}</button
		>
	{/each}
</div>
