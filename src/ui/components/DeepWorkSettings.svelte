<script lang="ts">
	import { CircleCheck, CircleDashed } from '@lucide/svelte';
	import { hooksStatus, type HooksStatus } from '#infrastructure/desktop/hooks';
	import { t } from '../i18n';

	let status = $state<HooksStatus | null>(null);
	$effect(() => {
		void hooksStatus().then((found) => (status = found));
	});
</script>

{#if status !== null}
	<section class="mt-4 rounded-lg border border-border bg-surface p-5" data-testid="deep-work-settings">
		<h2 class="text-[13.5px] font-semibold">{t('deepWork.settings.title')}</h2>
		<p class="mt-1 text-[12.5px] text-text-2">{t('deepWork.settings.help')}</p>
		<p class="num mt-3 rounded-md bg-hover px-2.5 py-1.5 text-[12px] break-all select-text" data-testid="deep-work-folder">{status.folder}</p>
		<ul class="mt-2 flex flex-col gap-1 text-[12.5px]">
			{#each [{ name: 'deep-work-start', found: status.start }, { name: 'deep-work-end', found: status.end }] as script (script.name)}
				<li class="flex items-center gap-2" data-testid="deep-work-script" data-found={script.found}>
					{#if script.found}<CircleCheck size={14} strokeWidth={1.75} class="text-ok" aria-hidden="true" />{:else}<CircleDashed size={14} strokeWidth={1.75} class="text-text-3" aria-hidden="true" />{/if}
					<span class="num">{script.name}</span>
					<span class="text-text-3">{t(script.found ? 'deepWork.settings.found' : 'deepWork.settings.missing')}</span>
				</li>
			{/each}
		</ul>
		<p class="mt-2 text-[12px] text-text-3">{t('deepWork.settings.variables')}</p>
	</section>
{/if}
