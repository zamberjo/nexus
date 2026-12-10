<script lang="ts">
	import type { IssueLabel } from '#core/domain/task/issue-details';

	// Label de GitHub: tinte suave de su color y texto en ese color mezclado con el del tema para que se lea.
	let { label, dot = false }: { label: IssueLabel; /** Punto de color y nombre, sin píldora (Bandeja compacta). */ dot?: boolean } = $props();
</script>

{#if dot}
<span class="inline-flex max-w-[120px] flex-none items-center gap-[5px] text-[11.5px] leading-none text-text-2" data-testid="label"
	><span class="size-[7px] flex-none rounded-full" style="background: #{label.color}"></span><span class="truncate">{label.name}</span></span
>
{:else}
<span
	class="inline-flex h-[18px] max-w-[120px] flex-none items-center truncate rounded-sm px-1.5 text-[11px] font-medium"
	style="background: color-mix(in srgb, #{label.color} var(--nx-lbt), transparent); color: color-mix(in srgb, #{label.color} 70%, var(--nx-text))"
	data-testid="label">{label.name}</span
>
{/if}
