<script lang="ts">
	// Qué items del Project se importan como tareas: "solo asignadas a mí" y columnas excluidas.
	let {
		columns,
		onlyAssignedToMe = $bindable(),
		excludedColumnOptionIds = $bindable()
	}: {
		columns: readonly { readonly id: string; readonly name: string }[];
		onlyAssignedToMe: boolean;
		excludedColumnOptionIds: string[];
	} = $props();

	function toggle(optionId: string, checked: boolean) {
		excludedColumnOptionIds = checked
			? [...excludedColumnOptionIds, optionId]
			: excludedColumnOptionIds.filter((id) => id !== optionId);
	}
</script>

<fieldset class="space-y-2" data-testid="import-filter">
	<legend class="text-neutral-500">Qué issues se importan como tareas</legend>
	<label class="flex items-center gap-2 text-neutral-300">
		<input type="checkbox" bind:checked={onlyAssignedToMe} data-testid="filter-only-mine" />
		Solo las asignadas a mí
	</label>
	<div>
		<span class="text-neutral-500">No importar las que estén en:</span>
		<div class="mt-1 flex flex-wrap gap-x-4 gap-y-1">
			{#each columns as column (column.id)}
				<label class="flex items-center gap-1.5 text-neutral-300">
					<input
						type="checkbox"
						value={column.id}
						checked={excludedColumnOptionIds.includes(column.id)}
						onchange={(e) => toggle(column.id, e.currentTarget.checked)}
						data-testid="filter-exclude"
					/>
					{column.name}
				</label>
			{/each}
		</div>
	</div>
</fieldset>
