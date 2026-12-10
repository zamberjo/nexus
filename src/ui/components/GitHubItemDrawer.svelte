<script lang="ts">
	import { ArrowUpRight, BellOff, Check, ChevronDown, ChevronUp, CircleDot, Clock, GitMerge, Play, RefreshCw, Sun, User, WifiOff, X } from '@lucide/svelte';
	import type { InboxEntry } from '#core/application/github-inbox/inbox-view';
	import type { GitHubIssueConversation } from '#core/application/ports/github';
	import type { AppError } from '#core/shared/errors';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { age, refOf, whyText } from '../github-inbox-format';
	import GitHubMarkdown from './GitHubMarkdown.svelte';
	import LabelChip from './LabelChip.svelte';
	import Avatar from './Avatar.svelte';
	import Kbd from './Kbd.svelte';

	/**
	 * Detalle de un elemento del Inbox en un panel a la derecha, sin tapar la
	 * lista: por qué lo ves, las acciones, la conversación (se pide a GitHub al
	 * abrirlo) y una caja para comentar. Si no se puede publicar, el texto se
	 * queda como borrador para reintentarlo.
	 */
	let {
		entry,
		position,
		total,
		taskId,
		linked = [],
		onopenlinked = () => {},
		now,
		onclose,
		onstep,
		ondone,
		onsnooze,
		onmute,
		onopen,
		onplan,
		ontimer
	}: {
		entry: InboxEntry;
		position: number;
		total: number;
		/** Tarea de Nexus de esa issue; sin ella no se puede planificar ni cronometrar. */
		taskId: string | null;
		/** Issues que cierra la PR, con su tarea de Nexus si la hay. */
		linked?: readonly { key: string; title: string; url: string; taskId: string | null }[];
		onopenlinked?: (linked: { key: string; title: string; url: string; taskId: string | null }) => void;
		now: number;
		onclose: () => void;
		onstep: (offset: number) => void;
		ondone: () => void;
		onsnooze: () => void;
		onmute: () => void;
		onopen: () => void;
		onplan: () => void;
		ontimer: () => void;
	} = $props();

	const item = $derived(entry.item);
	let conversation = $state<GitHubIssueConversation | 'loading' | 'none'>('loading');
	let loadError = $state<string | null>(null);
	/** Borrador de cada elemento: cambiar de elemento no pierde lo escrito. */
	const drafts = new Map<string, string>();
	let draft = $state('');
	let sending = $state(false);
	let sendError = $state<AppError | null>(null);
	let textarea = $state<HTMLTextAreaElement | null>(null);

	$effect(() => {
		const key = item.key;
		const nodeId = item.nodeId;
		draft = drafts.get(key) ?? '';
		sendError = null;
		loadError = null;
		if (nodeId === null || item.kind === 'release') {
			conversation = 'none';
			return;
		}
		conversation = 'loading';
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			const got = await app.value.inbox.conversation.execute(nodeId);
			if (item.key !== key) return;
			if (got.isErr()) {
				loadError = errorMessage(got.error);
				conversation = 'none';
				return;
			}
			conversation = got.value ?? 'none';
		})();
	});

	export function reply() {
		textarea?.focus();
	}

	async function send(close: boolean) {
		if (item.nodeId === null || item.kind === 'release' || draft.trim() === '' || sending) return;
		sending = true;
		const app = await nexus();
		if (app.isErr()) return;
		const sent = await app.value.inbox.comment.execute(item.nodeId, item.kind, draft, close);
		sending = false;
		if (sent.isErr()) {
			sendError = sent.error;
			return;
		}
		sendError = null;
		draft = '';
		drafts.delete(item.key);
		const again = await app.value.inbox.conversation.execute(item.nodeId);
		if (again.isOk() && again.value !== null) conversation = again.value;
	}

	const stateLabel = $derived(
		item.pullRequest === null ? (item.kind === 'release' ? 'Release' : 'Abierta') : item.pullRequest.state === 'merged' ? 'Fusionada' : item.pullRequest.draft ? 'Borrador' : 'Abierta'
	);
	const REVIEW_TEXT = { approved: 'Aprobó', changes_requested: 'Pidió cambios', commented: 'Comentó', dismissed: 'Descartada' } as const;
	const REVIEW_TONE = { approved: 'bg-ok-bg text-ok', changes_requested: 'bg-err-bg text-err', commented: 'bg-hover text-text-2', dismissed: 'bg-hover text-text-3' } as const;
	const iconButton = 'inline-flex size-6 items-center justify-center rounded-md text-text-2 hover:bg-hover hover:text-text';
	const button = 'inline-flex h-7 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-2.5 text-[13px] font-medium hover:bg-hover disabled:opacity-40';
</script>

<aside
	class="nx-drawer-in fixed top-11 right-0 bottom-0 z-40 flex w-[540px] max-w-[92vw] flex-col border-l border-border-strong bg-surface shadow-2"
	aria-label="Detalle de {refOf(item)}"
	data-testid="gh-drawer"
	data-key={item.key}
>
	<header class="flex h-11 flex-none items-center gap-1.5 border-b border-border pr-3 pl-4">
		<span class="num text-xs text-text-2" data-testid="gh-drawer-ref">{refOf(item)}</span>
		<button type="button" class={iconButton} aria-label="Abrir en GitHub (o)" data-tip="Abrir en GitHub, en el navegador (o)" onclick={onopen} data-testid="gh-drawer-open"
			><ArrowUpRight size={14} strokeWidth={1.75} /></button
		>
		<span class="flex-1"></span>
		<button type="button" class={iconButton} aria-label="Elemento anterior (k)" data-tip="Elemento anterior (k)" disabled={position === 0} onclick={() => onstep(-1)} data-testid="gh-drawer-prev"
			><ChevronUp size={14} strokeWidth={1.75} /></button
		>
		<button type="button" class={iconButton} aria-label="Elemento siguiente (j)" data-tip="Elemento siguiente (j)" disabled={position >= total - 1} onclick={() => onstep(1)} data-testid="gh-drawer-next"
			><ChevronDown size={14} strokeWidth={1.75} /></button
		>
		<span class="num text-[11.5px] text-text-3" data-testid="gh-drawer-position">{position + 1} de {total}</span>
		<span class="mx-1 h-4 w-px bg-border"></span>
		<button type="button" class={iconButton} aria-label="Cerrar (Esc)" data-tip="Cerrar el detalle (Esc)" onclick={onclose} data-testid="gh-drawer-close"><X size={14} strokeWidth={1.75} /></button>
		<Kbd keys={['Esc']} />
	</header>

	<div class="min-h-0 flex-1 overflow-auto">
		<section class="flex flex-col gap-3 px-5 pt-[18px] pb-3.5">
			<h2 class="text-xl leading-tight font-semibold" data-testid="gh-drawer-title">{item.title}</h2>
			<div class="flex flex-wrap items-center gap-2 text-xs text-text-3">
				<span class="inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-xs font-medium {stateLabel === 'Fusionada' ? 'bg-pr-merged/15 text-pr-merged' : 'bg-ok-bg text-ok'}"
					>{#if stateLabel === 'Fusionada'}<GitMerge size={13} strokeWidth={1.75} aria-hidden="true" />{:else}<CircleDot size={13} strokeWidth={1.75} aria-hidden="true" />{/if}{stateLabel}</span
				>
				{#each item.labels as label (label.name)}<LabelChip {label} />{/each}
				{#if item.assignees.length > 0}
					<span class="inline-flex items-center gap-1">asignada a {#each item.assignees as login (login)}<Avatar {login} size={18} /><span class="font-medium text-text-2">@{login}</span>{/each}</span>
				{/if}
			</div>
			<div class="flex items-start gap-2.5 rounded-lg bg-accent-bg px-3 py-2.5" data-testid="gh-drawer-why">
				<User size={16} strokeWidth={1.75} class="mt-0.5 flex-none text-accent" aria-hidden="true" />
				<div class="flex flex-col gap-0.5">
					<span class="text-[11px] font-semibold tracking-wide text-accent">POR QUÉ LO VES</span>
					<span class="text-[13px]">{whyText(item)} · hace {age(item.atEpochMs, now)}</span>
				</div>
			</div>
			{#if linked.length > 0}
				<div class="flex flex-col gap-1.5 rounded-lg border border-border px-3 py-2.5" data-testid="gh-drawer-linked">
					<span class="text-[11px] font-semibold tracking-wide text-text-3">ISSUE QUE CIERRA</span>
					{#each linked as issue (issue.key)}
						<div class="flex items-center gap-2 text-[13px]" data-testid="gh-drawer-linked-issue" data-key={issue.key}>
							<span class="num flex-none text-xs text-text-2">{issue.key}</span>
							<span class="min-w-0 flex-1 truncate">{issue.title}</span>
							<button
								type="button"
								class="inline-flex h-6 flex-none items-center gap-1 rounded-md border border-border-strong bg-surface px-2 text-xs font-medium hover:bg-hover"
								data-tip={issue.taskId === null ? 'No es una tarea de Nexus: abrirla en GitHub' : 'Abrir su tarea en Nexus, con su tiempo y su plan'}
								onclick={() => onopenlinked(issue)}
								data-testid="gh-drawer-linked-open">{issue.taskId === null ? 'Abrir en GitHub' : 'Abrir tarea'}</button
							>
						</div>
					{/each}
				</div>
			{/if}
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="inline-flex h-7 items-center gap-1.5 rounded-md bg-accent-solid px-2.5 text-[13px] font-medium text-on-accent disabled:opacity-40"
					disabled={taskId === null}
					data-tip={taskId === null
						? 'Solo se puede planificar lo que ya es una tarea de Nexus (una issue importada de tus Projects)'
						: item.kind === 'pull_request'
							? 'Añadir al plan de hoy la tarea de la issue que cierra (p)'
							: 'Añadir su tarea al plan de hoy (p)'}
					onclick={onplan}
					data-testid="gh-drawer-plan"><Sun size={14} strokeWidth={1.75} aria-hidden="true" />Planificar hoy <Kbd keys={['p']} /></button
				>
				<button
					type="button"
					class={button}
					disabled={taskId === null}
					data-tip={taskId === null ? 'Solo se puede cronometrar lo que ya es una tarea de Nexus' : 'Cronometrar su tarea (Ctrl ↵)'}
					onclick={ontimer}
					data-testid="gh-drawer-timer"><Play size={14} strokeWidth={1.75} aria-hidden="true" />Cronometrar <Kbd keys={['Ctrl', '↵']} /></button
				>
				<span class="flex-1"></span>
				<button type="button" class={button} data-tip="Marcar como hecho; vuelve si hay novedades (e)" onclick={ondone} data-testid="gh-drawer-done"><Check size={14} strokeWidth={1.75} aria-hidden="true" />Hecho <Kbd keys={['e']} /></button>
				<button type="button" class={button} data-tip="Posponer hasta más tarde (s)" onclick={onsnooze} data-testid="gh-drawer-snooze"><Clock size={14} strokeWidth={1.75} aria-hidden="true" />Posponer <Kbd keys={['s']} /></button>
				<button type="button" class={button} data-tip="Silenciar el hilo: no vuelve a salir (m)" onclick={onmute} data-testid="gh-drawer-mute"><BellOff size={14} strokeWidth={1.75} aria-hidden="true" />Silenciar <Kbd keys={['m']} /></button>
			</div>
		</section>

		<section class="border-t border-border pb-4">
			{#if conversation === 'loading'}
				<div class="flex flex-col gap-3.5 px-5 py-4" data-testid="gh-drawer-loading">
					{#each [0, 1] as i (i)}
						<div class="flex gap-3">
							<div class="nx-skeleton size-7 flex-none rounded-full"></div>
							<div class="flex flex-1 flex-col gap-2"><div class="nx-skeleton h-[11px] w-[140px]"></div><div class="nx-skeleton h-[11px] w-[96%]"></div><div class="nx-skeleton h-[11px] w-[60%]"></div></div>
						</div>
					{/each}
				</div>
			{:else if conversation === 'none'}
				<p class="px-5 pt-4 text-xs text-text-3" data-testid="gh-drawer-no-conversation">{loadError ?? (item.kind === 'release' ? 'Las releases se leen en GitHub.' : 'Sin conversación que enseñar aquí.')}</p>
			{:else}
				<div class="flex items-baseline gap-2 px-5 pt-3.5">
					<span class="text-xs font-semibold text-text-2">Conversación</span>
					<span class="num text-[11.5px] text-text-3">{conversation.totalComments + 1} {conversation.totalComments === 0 ? 'mensaje' : 'mensajes'}</span>
				</div>
				{#each [conversation.description, ...conversation.comments] as comment, i (comment.url + i)}
					<article class="flex gap-3 px-5 pt-3.5 pb-1" data-testid="gh-comment">
						<Avatar login={comment.author ?? '?'} size={28} />
						<div class="min-w-0 flex-1">
							<div class="flex items-center gap-2 text-[12.5px]">
								<span class="font-semibold">@{comment.author ?? 'ghost'}</span>
								<span class="text-text-3">hace {age(comment.createdAtEpochMs, now)}</span>
								{#if comment.author !== null && comment.author === item.author}<span class="inline-flex h-4 items-center rounded-sm border border-border-strong px-1 text-[10.5px] font-semibold text-text-2">Autor</span>{/if}
								{#if comment.kind === 'review' && comment.reviewState !== null}
									<span class="inline-flex h-[18px] items-center rounded-sm px-1.5 text-[11px] font-medium {REVIEW_TONE[comment.reviewState]}" data-testid="gh-review-state">{REVIEW_TEXT[comment.reviewState]}</span>
								{/if}
								{#if comment.kind === 'review_comment' && comment.path !== null}
									<span class="num inline-flex h-[18px] max-w-[220px] items-center truncate rounded-sm bg-hover px-1.5 text-[11px] text-text-2" data-tip="Comentario de review en {comment.path}" data-testid="gh-review-path">{comment.path}</span>
								{/if}
							</div>
							<div class="mt-1 text-[13.5px]">
								{#if comment.bodyHtml.trim() === ''}<span class="text-text-3 italic">Sin descripción.</span>{:else}<GitHubMarkdown html={comment.bodyHtml} testId="gh-comment-body" />{/if}
							</div>
						</div>
					</article>
				{/each}
			{/if}
		</section>
	</div>

	{#if item.nodeId !== null && item.kind !== 'release'}
		<form
			class="flex flex-none flex-col gap-2.5 border-t border-border bg-surface px-5 py-3"
			onsubmit={(e) => {
				e.preventDefault();
				void send(false);
			}}
			data-testid="gh-comment-form"
		>
			{#if sendError !== null}
				<div class="flex items-center gap-2 rounded-lg bg-err-bg px-3 py-2 text-[12.5px] text-err" role="alert" data-testid="gh-comment-error">
					<WifiOff size={16} strokeWidth={1.75} class="flex-none" aria-hidden="true" />
					<span class="flex-1"
						>{sendError.kind === 'NetworkError' ? 'No se pudo publicar el comentario: sin conexión. Queda guardado como borrador.' : `No se pudo publicar el comentario: ${errorMessage(sendError)}`}</span
					>
					<button type="button" class="inline-flex h-6 items-center gap-1 rounded-md border border-border-strong bg-surface px-2 text-xs font-medium text-text hover:bg-hover" data-tip="Volver a intentar publicarlo (r)" onclick={() => send(false)} data-testid="gh-comment-retry"
						><RefreshCw size={12} strokeWidth={1.75} aria-hidden="true" />Reintentar</button
					>
				</div>
			{/if}
			<textarea
				bind:this={textarea}
				bind:value={draft}
				oninput={() => drafts.set(item.key, draft)}
				onkeydown={(e) => {
					if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
						e.preventDefault();
						e.stopPropagation();
						void send(false);
					}
					if (e.key === 'Escape') {
						e.stopPropagation();
						textarea?.blur();
					}
				}}
				rows="3"
				placeholder="Escribe un comentario… (Markdown)"
				aria-label="Comentario"
				class="w-full resize-none rounded-lg border border-border-strong bg-bg px-3 py-2.5 text-[13.5px] outline-none placeholder:text-text-3 focus:border-accent-solid"
				data-testid="gh-comment-input"
			></textarea>
			<div class="flex items-center gap-2.5">
				<span class="text-[11.5px] text-text-3">Markdown · <span class="font-mono">@</span> para mencionar</span>
				<span class="flex-1"></span>
				<button type="button" class={button} disabled={draft.trim() === '' || sending} data-tip="Publicar el comentario y cerrar la {item.kind === 'issue' ? 'issue' : 'PR'} en GitHub" onclick={() => send(true)} data-testid="gh-comment-close"
					>Comentar y cerrar</button
				>
				<button
					type="submit"
					class="inline-flex h-7 items-center gap-1.5 rounded-md bg-accent-solid px-2.5 text-[13px] font-medium text-on-accent disabled:opacity-40"
					disabled={draft.trim() === '' || sending}
					data-tip="Publicar el comentario en GitHub (Ctrl ↵)"
					data-testid="gh-comment-send">Comentar <Kbd keys={['Ctrl', '↵']} /></button
				>
			</div>
		</form>
	{/if}

	<footer class="flex h-[34px] flex-none items-center gap-3.5 border-t border-border px-4 text-[11.5px] text-text-3">
		<span class="inline-flex items-center gap-1"><Kbd keys={['j', 'k']} /> otro elemento</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['e']} /> hecho</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['s']} /> posponer</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['m']} /> silenciar</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['r']} /> responder</span>
		<span class="inline-flex items-center gap-1"><Kbd keys={['Esc']} /> cerrar</span>
	</footer>
</aside>
