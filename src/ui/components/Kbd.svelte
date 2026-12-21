<script lang="ts">
	// Key or key combination (Ctrl K), styled as a key per the design.
	let { keys }: { keys: readonly string[] } = $props();
</script>

<span class="inline-flex flex-none items-center gap-[3px]">
	{#each keys as key (key)}
		<kbd
			class="num inline-flex h-4 min-w-4 items-center justify-center rounded-sm border border-border-strong bg-surface px-1 text-[10px] leading-none font-medium text-text-2"
			>{key}</kbd
		>
	{/each}
</span>
