<script lang="ts">
	import type { IssueLabel } from '#core/domain/task/issue-details';

	// Label de GitHub: tinte suave de su color y texto en ese color mezclado con el del tema para que se lea.
	let { label }: { label: IssueLabel } = $props();
</script>

<span
	class="inline-flex h-[18px] max-w-[120px] flex-none items-center truncate rounded-sm px-1.5 text-[11px] font-medium"
	style="background: color-mix(in srgb, #{label.color} 16%, transparent); color: color-mix(in srgb, #{label.color} 70%, var(--nx-text))"
	data-testid="label">{label.name}</span
>
