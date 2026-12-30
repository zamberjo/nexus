<script lang="ts">
	import { Bug, ChevronDown, ChevronRight, Code, Copy, Download, RefreshCw, X } from '@lucide/svelte';
	import logo from '#lib/assets/nexus-logo.svg';
	import { aboutInfo, type AboutInfo } from '#infrastructure/desktop/about';
	import { about } from '../about.svelte';
	import { parseChangelog, type ChangelogVersion } from '../changelog';
	import { copyText } from '../clipboard';
	import { errorMessage } from '../error-message';
	import { rememberFocus } from '../focus-return';
	import { formatDay } from '../format';
	import { nexus } from '../nexus';
	import { showToast } from '../toasts.svelte';
	import { checkForUpdate, updates } from '../updates.svelte';
	import { t } from '../i18n';

	const AUTHOR = { name: 'Jose Zambudio', url: 'https://josezambudiobernabeu.com' };
	const REPOSITORY = 'https://github.com/zamberjo/nexus';
	const LICENSE = 'AGPL 3';

	let panel = $state<HTMLElement | null>(null);
	let info = $state<AboutInfo | null>(null);
	let versions = $state<readonly ChangelogVersion[]>([]);
	let showPrevious = $state(false);
	let check = $state<{ state: 'idle' | 'running' | 'current' } | { state: 'failed'; message: string }>({ state: 'idle' });
	const current = $derived(versions.find((v) => v.version === info?.version) ?? null);
	const previous = $derived(current === null ? versions : versions.slice(versions.indexOf(current) + 1));
	const details = $derived(
		info === null
			? []
			: [
					{ id: 'system', label: t('about.details.system'), value: info.system },
					{ id: 'package', label: t('about.details.package'), value: info.package ?? t('about.development') },
					{ id: 'commit', label: t('about.details.commit'), value: info.commit ?? '—' },
					{ id: 'webview', label: t('about.details.webview'), value: info.webview ?? '—' },
					{ id: 'tauri', label: t('about.details.tauri'), value: info.tauri },
					{ id: 'sqlite', label: t('about.details.sqlite'), value: info.sqlite }
				]
	);
	const close = () => (about.open = false);

	$effect(() => {
		if (!about.open) return;
		const restoreFocus = rememberFocus(() => panel);
		panel?.focus();
		check = { state: 'idle' };
		showPrevious = false;
		void aboutInfo().then((found) => (info = found));
		// Bundled with the app, so it is there offline, and only loaded here.
		void import('../../../CHANGELOG.md?raw').then((file) => (versions = parseChangelog(file.default)));
		return restoreFocus;
	});

	async function open(url: string) {
		const app = await nexus();
		if (app.isErr()) return;
		const opened = await app.value.links.open.execute(url);
		if (opened.isErr()) showToast({ kind: 'error', message: errorMessage(opened.error), action: null });
	}

	/** The data folder stays out: its path has the user's name, and this ends up in public issues. */
	const report = () => [`Nexus ${info?.version ?? ''}`, ...details.map((d) => `${d.label}: ${d.value}`)].join('\n');

	async function copy() {
		const copied = await copyText(report());
		showToast({ kind: copied ? 'info' : 'error', message: t(copied ? 'about.copied' : 'about.copyFailed'), action: null });
	}

	async function look() {
		check = { state: 'running' };
		const failure = await checkForUpdate();
		check = failure === null ? { state: 'current' } : { state: 'failed', message: errorMessage(failure) };
	}

	/** On the window, before any other: the screen underneath has single-key shortcuts, and a button that gets disabled drops the focus. */
	function onKeydown(event: KeyboardEvent) {
		if (!about.open) return;
		event.stopImmediatePropagation();
		if (event.key !== 'Escape') return;
		event.preventDefault();
		close();
	}

	function seeUpdate() {
		close();
		updates.open = true;
	}
</script>

<svelte:window onkeydowncapture={onKeydown} />

{#snippet changes(version: ChangelogVersion)}
	{#each version.groups as group (group.kind)}
		<h4 class="mt-2.5 text-[12px] font-semibold text-text-2">{t(`about.kind.${group.kind}`)}</h4>
		<ul class="mt-1 flex list-disc flex-col gap-1 pl-[18px] text-[12.5px]" lang="en">
			{#each group.entries as entry (entry.text)}<li data-testid="about-change">{#if entry.scope !== null}<span class="mr-1.5 text-text-3">{entry.scope}</span>{/if}{entry.text}</li>{/each}
		</ul>
	{/each}
	{#if version.dependencies > 0}<p class="mt-2 text-[12px] text-text-3">{t('about.dependencies', version.dependencies)}</p>{/if}
{/snippet}

{#if about.open}
	<div class="nx-scrim-in fixed inset-0 z-50 grid place-items-center bg-scrim p-6" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
		<div
			bind:this={panel}
			class="nx-palette-in flex max-h-[calc(100vh-3rem)] w-[540px] max-w-full flex-col rounded-xl border border-border bg-surface shadow-2 outline-none"
			role="dialog"
			aria-modal="true"
			aria-labelledby="about-title"
			tabindex="-1"
			data-testid="about-dialog"
		>
			<header class="flex items-center gap-3.5 border-b border-border py-4 pr-3 pl-5">
				<img src={logo} alt="" class="size-12 flex-none" />
				<div class="min-w-0 flex-1">
					<h2 id="about-title" class="text-[15px] font-semibold">{t('about.title')}</h2>
					<p class="text-[12.5px] text-text-2">{t('about.tagline')}</p>
					{#if info !== null}
						{const { commit } = $derived(info)}
						<p class="mt-0.5 flex items-center gap-2 text-[12.5px]">
							<span class="num font-medium" data-testid="about-version">{t('about.version', { version: info.version })}</span>
							{#if commit !== null}
								<button type="button" class="num text-text-3 hover:text-text hover:underline" data-tip={t('about.commitTip', { commit })} onclick={() => open(`${REPOSITORY}/commit/${commit}`)} data-testid="about-commit">{commit.slice(0, 7)}</button>
							{/if}
						</p>
					{/if}
				</div>
				<button type="button" class="nx-icon-btn self-start" aria-label={t('about.close')} data-tip={t('about.closeTip')} onclick={close} data-testid="about-close"><X size={15} strokeWidth={1.75} /></button>
			</header>

			<div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
				<section data-testid="about-news">
					<h3 class="text-[13px] font-semibold">{t('about.news')}{#if current !== null}<span class="ml-1.5 font-normal text-text-3">{t('about.newsDate', { date: formatDay(current.date) })}</span>{/if}</h3>
					{#if current !== null}{@render changes(current)}{:else}<p class="mt-1 text-[12.5px] text-text-3">{t('about.noNews')}</p>{/if}
					{#if previous.length > 0}
						<button type="button" class="mt-3 flex items-center gap-1 text-[12.5px] text-text-2 hover:text-text" aria-expanded={showPrevious} data-tip={t('about.previousTip')} onclick={() => (showPrevious = !showPrevious)} data-testid="about-previous"
							>{#if showPrevious}<ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />{:else}<ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />{/if}{t('about.previous')}</button
						>
						{#if showPrevious}
							{#each previous as version (version.version)}
								<div class="mt-3 border-l-2 border-border pl-3" data-testid="about-previous-version">
									<p class="text-[12.5px] font-medium"><span class="num">{version.version}</span> <span class="ml-1 font-normal text-text-3">{formatDay(version.date)}</span></p>
									{@render changes(version)}
								</div>
							{/each}
						{/if}
					{/if}
				</section>

				{#if info !== null}
					<section>
						<div class="flex items-center justify-between">
							<h3 class="text-[13px] font-semibold">{t('about.details.title')}</h3>
							<button type="button" class="nx-btn nx-btn-ghost nx-btn-sm" data-tip={t('about.copyTip')} onclick={copy} data-testid="about-copy"><Copy size={13} strokeWidth={1.75} aria-hidden="true" />{t('about.copy')}</button>
						</div>
						<dl class="mt-1 grid grid-cols-[88px_1fr] gap-x-3 gap-y-1 text-[12.5px]">
							{#each [...details, { id: 'data', label: t('about.details.dataFolder'), value: info.dataFolder }] as detail (detail.id)}
								<dt class="text-text-3">{detail.label}</dt>
								<dd class="num break-all select-text" data-testid="about-detail-{detail.id}">{detail.value}</dd>
							{/each}
						</dl>
					</section>
				{/if}
			</div>

			<footer class="flex flex-col gap-3 border-t border-border px-5 py-3.5">
				<div class="flex min-h-7 items-center gap-2 text-[12.5px]">
					<span class="flex-1 text-text-2">{t('about.author')} <button type="button" class="font-medium text-accent hover:underline" data-tip={t('about.authorTip', { url: AUTHOR.url })} onclick={() => open(AUTHOR.url)} data-testid="about-author">{AUTHOR.name}</button></span>
					<span class={check.state === 'failed' ? 'text-err' : 'text-text-3'} role="status" data-testid="about-check-result">{check.state === 'failed' ? t('about.checkFailed', { error: check.message }) : check.state === 'current' && updates.available === null ? t('about.upToDate') : ''}</span>
				</div>
				<button type="button" class="-mt-2 w-fit text-left text-[12px] text-text-3 hover:text-text hover:underline" data-tip={t('about.licenseTip')} onclick={() => open(`${REPOSITORY}/blob/main/LICENSE`)} data-testid="about-license">{t('about.license', { license: LICENSE })}</button>
				<div class="flex flex-wrap items-center gap-2">
					<button type="button" class="nx-btn nx-btn-ghost" data-tip={t('about.repositoryTip')} onclick={() => open(REPOSITORY)} data-testid="about-repository"><Code size={14} strokeWidth={1.75} aria-hidden="true" />{t('about.repository')}</button>
					<button type="button" class="nx-btn nx-btn-ghost" data-tip={t('about.reportTip')} onclick={() => open(`${REPOSITORY}/issues/new?${new URLSearchParams({ body: `\n\n---\n${report()}` })}`)} data-testid="about-report"><Bug size={14} strokeWidth={1.75} aria-hidden="true" />{t('about.report')}</button>
					<span class="flex-1"></span>
					{#if updates.available !== null}
						<button type="button" class="nx-btn nx-btn-primary" data-tip={t('about.availableTip')} onclick={seeUpdate} data-testid="about-update"><Download size={14} strokeWidth={1.75} aria-hidden="true" />{t('about.available', { version: updates.available.version })}</button>
					{:else}
						<button type="button" class="nx-btn nx-btn-secondary" data-tip={t('about.checkTip')} disabled={check.state === 'running'} onclick={look} data-testid="about-check"><RefreshCw size={14} strokeWidth={1.75} class={check.state === 'running' ? 'animate-spin' : ''} aria-hidden="true" />{check.state === 'running' ? t('about.checking') : t('about.check')}</button>
					{/if}
				</div>
			</footer>
		</div>
	</div>
{/if}
