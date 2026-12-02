<script lang="ts">
	import { CircleCheck, CircleDot, CircleX } from '@lucide/svelte';
	import type { PullRequestChecks } from '#core/domain/task/linked-pull-request';

	// Checks/CI de la PR: icono del estado global y cuántos han pasado.
	let { checks, showCount = true }: { checks: PullRequestChecks; showCount?: boolean } = $props();
	const LABEL = { success: 'checks en verde', failure: 'checks fallidos', pending: 'checks en curso' } as const;
	const TONE = { success: 'var(--nx-ok)', failure: 'var(--nx-err)', pending: 'var(--nx-warn)' } as const;
	const Icon = $derived(checks.state === 'success' ? CircleCheck : checks.state === 'failure' ? CircleX : CircleDot);
</script>

<span
	class="inline-flex flex-none items-center gap-1 text-[11px]"
	style="color: {TONE[checks.state]}"
	data-tip="{checks.passed}/{checks.total} {LABEL[checks.state]}"
	data-testid="checks"
	data-state={checks.state}
	><Icon size={13} strokeWidth={2} aria-hidden="true" />{#if showCount}<span class="num">{checks.passed}/{checks.total}</span>{/if}<span class="sr-only">{LABEL[checks.state]}</span></span
>
