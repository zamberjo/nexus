<script lang="ts">
	import { GitBranch } from '@lucide/svelte';

	// Rama de la PR, en monoespaciada y atenuada.
	let { branch }: { branch: string } = $props();
</script>

<span class="inline-flex min-w-0 items-center gap-1 text-[11px] text-text-3" data-tip={branch} data-testid="branch"
	><GitBranch size={12} strokeWidth={1.75} class="flex-none" aria-hidden="true" /><span class="num truncate">{branch}</span></span
>
