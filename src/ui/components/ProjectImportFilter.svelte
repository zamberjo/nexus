<script lang="ts">
	import { t } from '../i18n';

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
	<legend class="text-text-3">{t('settings.importFilter.legend')}</legend>
	<label class="flex items-center gap-2 text-text-2">
		<input type="checkbox" bind:checked={onlyAssignedToMe} data-testid="filter-only-mine" />
		{t('settings.importFilter.onlyMine')}
	</label>
	<div>
		<span class="text-text-3">{t('settings.importFilter.exclude')}</span>
		<div class="mt-1 flex flex-wrap gap-x-4 gap-y-1">
			{#each columns as column (column.id)}
				<label class="flex items-center gap-1.5 text-text-2">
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
