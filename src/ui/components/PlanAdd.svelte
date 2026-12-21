<script lang="ts">
	import { CircleDot, Plus } from '@lucide/svelte';
	import type { Task } from '#core/domain/task/task';
	import type { AppError } from '#core/shared/errors';
	import { nexus } from '../nexus';
	import { planAddChoice, type PlanAddOption } from '../plan-add';
	import { createTask, planForDay } from '../task-actions';
	import Kbd from './Kbd.svelte';
	import { t } from '../i18n';

	/**
	 * «Añadir al plan…» de Hoy: mientras se escribe busca entre las tareas
	 * abiertas (`#773`, `acme/api#773` o palabras del título). Enter planifica
	 * la que encaja o, si no hay ninguna, crea una tarea local y la planifica.
	 */
	let {
		date,
		plannedIds,
		onError
	}: {
		/** Día del plan; `null` es hoy. */
		date: string | null;
		plannedIds: ReadonlySet<string>;
		onError: (error: AppError | string | null) => void;
	} = $props();

	let text = $state('');
	let found = $state<readonly Task[]>([]);
	/** Selección movida con ↑/↓; `null` mientras se use la que propone `planAddChoice`. */
	let moved = $state<number | null>(null);
	let searchSeq = 0;

	const choice = $derived(planAddChoice(text, found, plannedIds));
	const selected = $derived(moved !== null && moved < choice.options.length ? moved : choice.selected);

	$effect(() => {
		const query = text.trim();
		moved = null;
		const seq = ++searchSeq;
		if (query === '') {
			found = [];
			return;
		}
		const timer = setTimeout(async () => {
			const app = await nexus();
			if (app.isErr() || seq !== searchSeq) return;
			const result = await app.value.tasks.search.execute(`${query} is:open`);
			if (seq === searchSeq) found = result.isOk() ? result.value : [];
		}, 80);
		return () => clearTimeout(timer);
	});

	async function choose(option: PlanAddOption | undefined) {
		if (option === undefined) {
			onError(choice.message);
			return;
		}
		let taskId: string;
		if (option.kind === 'task') {
			taskId = option.task.id.value;
		} else {
			const created = await createTask(option.title);
			if ('error' in created) return onError(created.error);
			taskId = created.id;
		}
		const failure = await planForDay([taskId], date);
		onError(failure);
		if (failure === null) {
			text = '';
			found = [];
		}
	}

	function onkeydown(event: KeyboardEvent) {
		const count = choice.options.length;
		if (event.key === 'ArrowDown' && count > 0) {
			event.preventDefault();
			moved = (selected + 1) % count;
		} else if (event.key === 'ArrowUp' && count > 0) {
			event.preventDefault();
			moved = (selected - 1 + count) % count;
		} else if (event.key === 'Escape' && text !== '') {
			event.stopPropagation();
			text = '';
		}
	}

	/** Espera a que la búsqueda de lo escrito haya contestado antes de elegir con Enter. */
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (text.trim() === '') return;
		const app = await nexus();
		if (app.isOk()) {
			const seq = ++searchSeq;
			const result = await app.value.tasks.search.execute(`${text.trim()} is:open`);
			if (seq === searchSeq) found = result.isOk() ? result.value : [];
		}
		await choose(choice.options[selected]);
	}
</script>

<div class="relative">
	<form class="flex h-[34px] items-center gap-2 border-t border-border px-3 text-text-3" onsubmit={submit}>
		<Plus size={14} strokeWidth={1.75} aria-hidden="true" />
		<input
			bind:value={text}
			{onkeydown}
			placeholder={t('today.planAdd.placeholder')}
			aria-label={t('today.planAdd.label')}
			aria-autocomplete="list"
			aria-expanded={choice.options.length > 0}
			class="min-w-0 flex-1 bg-transparent text-[13px] text-text outline-none placeholder:text-text-3"
			data-testid="plan-new-title"
		/>
		<Kbd keys={['↵']} />
	</form>
	{#if text.trim() !== '' && (choice.options.length > 0 || choice.message !== null)}
		<ul class="absolute top-full right-0 left-0 z-20 mt-1 overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-2" role="listbox" data-testid="plan-suggestions">
			{#each choice.options as option, i (option.kind === 'task' ? option.task.id.value : 'create')}
				<li role="option" aria-selected={i === selected}>
					<button data-tip={option.kind === 'task' ? t('today.planAdd.planTip') : t('today.planAdd.createTip')}
						type="button"
						class="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[13px] {i === selected ? 'bg-active text-text' : 'text-text-2 hover:bg-hover'}"
						onpointerdown={(e) => e.preventDefault()}
						onclick={() => choose(option)}
						data-testid="plan-suggestion"
						data-kind={option.kind}
						data-selected={i === selected}
					>
						{#if option.kind === 'task'}
							<CircleDot size={13} class="flex-none text-text-3" aria-hidden="true" />
							<span class="min-w-0 flex-1 truncate" data-testid="plan-suggestion-title">{option.task.title.value}</span>
							<span class="num flex-none text-[11px] text-text-3">{option.task.github?.issue.toString() ?? t('today.row.local')}</span>
						{:else}
							<Plus size={13} class="flex-none text-text-3" aria-hidden="true" />
							<span class="min-w-0 flex-1 truncate" data-testid="plan-suggestion-title">{t('today.planAdd.create', { title: option.title })}</span>
							<span class="flex-none text-[11px] text-text-3">{t('today.planAdd.newLocal')}</span>
						{/if}
					</button>
				</li>
			{/each}
			{#if choice.message !== null}
				<li class="px-3 py-1.5 text-[12.5px] text-text-3" data-testid="plan-suggestions-message">{choice.message}</li>
			{/if}
		</ul>
	{/if}
</div>
