<script lang="ts">
	import type { PriorityLevel } from '#core/domain/task/task-priority';

	/**
	 * Prioridad en 14 px: barras de 1 a 3 (baja, media, alta) y un «!» rojo si
	 * es urgente. Sin prioridad, el hueco queda vacío para que no se descuadre la fila.
	 */
	let { level, name }: { level: PriorityLevel; /** Nombre que enseña el tooltip (el de GitHub si lo hay). */ name: string } = $props();
	const active = $derived(level === 'low' ? 1 : level === 'medium' ? 2 : level === 'high' ? 3 : 0);
</script>

{#if level === 'urgent'}
	<span
		class="inline-flex size-3.5 flex-none cursor-help items-center justify-center rounded-[3px] bg-err text-[10px] leading-none font-bold text-on-err"
		data-tip="Prioridad {name}"
		data-testid="priority-glyph"
		data-level={level}>!</span
	>
{:else if level === 'none'}
	<span class="size-3.5 flex-none" data-testid="priority-glyph" data-level={level}></span>
{:else}
	<svg class="size-3.5 flex-none cursor-help" viewBox="0 0 14 14" aria-label="Prioridad {name}" data-tip="Prioridad {name}" data-testid="priority-glyph" data-level={level}>
		{#each [5, 8, 11] as height, i (i)}
			<rect x={1 + i * 4.5} y={13 - height} width="3" {height} rx="0.8" fill={i < active ? 'var(--nx-text-2)' : 'var(--nx-border-strong)'} />
		{/each}
	</svg>
{/if}
