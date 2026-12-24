<script lang="ts">
	import { ArrowUp } from '@lucide/svelte';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { formatMinutes, parseDuration } from '../format';
	import { movedUp, ruledColumns, toRules, withRule, type ColumnRule, type RuledColumn } from '../schedule-rules';
	import { t } from '../i18n';

	const DEFAULT_FALLBACK_MINUTES = 60;
	const RULES: readonly { value: ColumnRule; label: string; tip: string }[] = [
		{ value: 'first', label: t('settings.rules.first'), tip: t('settings.rules.firstTip') },
		{ value: 'normal', label: t('settings.rules.normal'), tip: t('settings.rules.normalTip') },
		{ value: 'never', label: t('settings.rules.never'), tip: t('settings.rules.neverTip') }
	];

	let columns = $state<readonly RuledColumn[]>([]);
	let stored: Parameters<typeof toRules>[1] = { preferredColumns: [], excludedColumns: [] };
	let fallback = $state<number | null>(null);
	let error = $state<string | null>(null);
	let saved = $state(false);

	$effect(() => {
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const [rules, projects] = await Promise.all([app.value.planning.rules.get.execute(), app.value.github.projects.configured.execute()]);
			if (rules.isErr() || projects.isErr()) return;
			stored = rules.value;
			columns = ruledColumns(rules.value, projects.value);
			fallback = rules.value.unestimatedFallback?.minutes ?? null;
		})();
	});

	async function save(change: { columns?: readonly RuledColumn[]; fallback?: number | null }) {
		saved = false;
		columns = change.columns ?? columns;
		if (change.fallback !== undefined) fallback = change.fallback;
		const app = await nexus();
		if (app.isErr()) return;
		const result = await app.value.planning.rules.update.execute({
			...toRules(columns, stored),
			unestimatedFallbackMinutes: fallback
		});
		error = result.isErr() ? errorMessage(result.error) : null;
		saved = result.isOk();
	}

	function saveFallback(text: string) {
		const minutes = parseDuration(text);
		if (minutes === null) error = t('settings.rules.fallbackInvalid');
		else void save({ fallback: minutes });
	}
</script>

<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="schedule-rules">
	<h2 class="flex items-center gap-2 text-[13.5px] font-semibold">
		{t('settings.rules.title')}
		{#if saved}<span class="text-[12px] font-normal text-ok" data-testid="schedule-rules-saved">{t('settings.saved')}</span>{/if}
	</h2>
	<p class="mt-1 text-[12.5px] text-text-2">{t('settings.rules.help')}</p>
	{#if columns.length === 0}
		<p class="mt-3 text-[12.5px] text-text-3" data-testid="schedule-rules-no-columns">{t('settings.rules.noColumns')}</p>
	{:else}
		<ul class="mt-3 divide-y divide-border rounded-md border border-border">
			{#each columns as column, i (column.name)}
				<li class="flex h-10 items-center gap-2 px-3 text-[13px]" data-testid="schedule-column" data-column={column.name} data-rule={column.rule}>
					<span class="num w-5 flex-none text-[12px] text-text-3">{column.rule === 'first' ? i + 1 : ''}</span>
					<span class="min-w-0 flex-1 truncate {column.rule === 'never' ? 'text-text-3 line-through' : ''}">{column.name}</span>
					{#if column.rule === 'first' && i > 0}
						<button type="button" class="nx-icon-btn nx-icon-btn-sm" aria-label={t('settings.rules.up', { column: column.name })} data-tip={t('settings.rules.up', { column: column.name })} onclick={() => save({ columns: movedUp(columns, column.name) })} data-testid="schedule-column-up"><ArrowUp size={13} strokeWidth={1.75} /></button>
					{/if}
					<div class="inline-flex gap-0.5 rounded-lg border border-border bg-bg p-0.5" role="radiogroup" aria-label={t('settings.rules.ruleOf', { column: column.name })}>
						{#each RULES as rule (rule.value)}
							<button
								type="button"
								role="radio"
								aria-checked={column.rule === rule.value}
								class="inline-flex h-[22px] items-center rounded-md border px-2 text-xs {column.rule === rule.value ? 'border-border-strong bg-elevated font-medium text-text' : 'border-transparent text-text-2 hover:text-text'}"
								data-tip={rule.tip}
								onclick={() => save({ columns: withRule(columns, column.name, rule.value) })}
								data-testid="schedule-rule"
								data-rule={rule.value}>{rule.label}</button
							>
						{/each}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
	<label class="mt-3 flex items-center gap-2.5 text-[13px]">
		<input type="checkbox" checked={fallback !== null} onchange={(e) => save({ fallback: e.currentTarget.checked ? DEFAULT_FALLBACK_MINUTES : null })} data-testid="schedule-unestimated" />
		{t('settings.rules.unestimated')}
	</label>
	{#if fallback !== null}
		<div class="mt-1.5 flex items-center gap-1.5 pl-[26px] text-[12.5px] text-text-2">
			{t('settings.rules.fallback')}
			{#key fallback}<input value={formatMinutes(fallback)} onchange={(e) => saveFallback(e.currentTarget.value)} aria-label={t('settings.rules.fallbackLabel')} class="nx-field nx-field-sm num w-[80px]" data-testid="schedule-fallback" />{/key}
		</div>
	{/if}
	{#if error !== null}<p class="mt-2 text-[12px] text-err" role="alert" data-testid="schedule-rules-error">{error}</p>{/if}
</section>
