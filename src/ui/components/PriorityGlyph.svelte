<script lang="ts">
	import { Flag } from '@lucide/svelte';
	import type { PriorityLevel } from '#core/domain/task/task-priority';
	import { t } from '../i18n';

	/**
	 * Prioridad como chip con bandera (rediseño 1.1): P0 (urgente) en rojo, P1
	 * (alta) en ámbar y el resto neutro. El texto es el nombre de GitHub si lo
	 * hay (P0, P1…) o el nivel de Nexus. Con `onlyHigh`, solo se ven P0 y P1
	 * (en Hoy); sin prioridad no se pinta nada.
	 */
	let { level, name, onlyHigh = false }: { level: PriorityLevel; name: string; onlyHigh?: boolean } = $props();
	const SHORT: Record<PriorityLevel, string> = { none: '', urgent: 'P0', high: 'P1', medium: 'P2', low: 'P3' };
	const label = $derived(/^p\d$/i.test(name.trim()) ? name.trim().toUpperCase() : SHORT[level]);
	const tone = $derived(
		level === 'urgent' ? 'bg-err/14 text-err' : level === 'high' ? 'bg-warn/14 text-warn' : 'border border-border text-text-2'
	);
	const visible = $derived(level !== 'none' && (!onlyHigh || level === 'urgent' || level === 'high'));
</script>

{#if visible}
	<span
		class="num inline-flex h-5 flex-none cursor-help items-center gap-1 rounded-sm px-1.5 text-[11px] leading-none font-semibold {tone}"
		data-tip={t('kanban.chips.priorityTip', { name })}
		data-testid="priority-glyph"
		data-level={level}><Flag size={11} strokeWidth={2} aria-hidden="true" />{label}</span
	>
{/if}
