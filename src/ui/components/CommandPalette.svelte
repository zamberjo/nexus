<script lang="ts">
	import { goto } from '$app/navigation';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { createTask, planForDay, toggleTaskTimer } from '../task-actions';
	import { syncAllProjects } from '../sync-status.svelte';
	import { openTask } from '../drawer';
	import { timer, toggleTimer } from '../timer.svelte';
	import { setTheme, theme } from '../theme.svelte';

	// Ctrl+K: buscar tareas con la sintaxis de búsqueda (#42, repo:, status:, is:open) y lanzar acciones.
	let { open = $bindable() }: { open: boolean } = $props();

	interface Item {
		readonly id: string;
		readonly label: string;
		readonly hint: string;
		readonly task: Task | null;
		readonly run: () => Promise<AppError | null>;
	}

	let query = $state('');
	let tasks = $state<readonly Task[]>([]);
	let selected = $state(0);
	let searching = $state(false);
	let error = $state<string | null>(null);
	let input = $state<HTMLInputElement | null>(null);

	const nav = (path: string) => async () => {
		await goto(path);
		return null;
	};

	const commands = $derived.by((): Item[] => {
		const list: Item[] = [
			{ id: 'go-today', label: 'Ir a Hoy', hint: 'Alt+1', task: null, run: nav('/') },
			{ id: 'go-inbox', label: 'Ir a Bandeja', hint: 'Alt+2', task: null, run: nav('/inbox') },
			{ id: 'go-kanban', label: 'Ir a Kanban', hint: 'Alt+3', task: null, run: nav('/kanban') },
			{ id: 'go-settings', label: 'Ir a Ajustes', hint: 'Ctrl+,', task: null, run: nav('/settings') },
			{
				id: 'theme',
				label: theme.resolved === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro',
				hint: '',
				task: null,
				run: async () => {
					await setTheme(theme.resolved === 'dark' ? 'light' : 'dark');
					return null;
				}
			},
			{
				id: 'sync',
				label: 'Sincronizar con GitHub',
				hint: '',
				task: null,
				run: async () => {
					await syncAllProjects();
					return null;
				}
			},
			{ id: 'timer', label: timer.running === null ? 'Reanudar cronómetro' : 'Pausar cronómetro', hint: 'Ctrl+.', task: null, run: toggleTimer }
		];
		const title = query.trim();
		if (title.length > 0 && !title.includes(':') && !title.startsWith('#')) {
			list.push({
				id: 'create',
				label: `Crear tarea «${title}»`,
				hint: '',
				task: null,
				run: async () => {
					const created = await createTask(title);
					if ('error' in created) return created.error;
					await openTask(created.id);
					return null;
				}
			});
		}
		const needle = title.toLowerCase();
		return list.filter((c) => c.id === 'create' || needle === '' || c.label.toLowerCase().includes(needle));
	});

	const items = $derived<Item[]>([
		...tasks.map((task) => ({
			id: `task-${task.id.value}`,
			label: task.title.value,
			hint: task.github?.issue.toString() ?? 'local',
			task,
			run: async () => {
				await openTask(task.id.value);
				return null;
			}
		})),
		...commands
	]);

	// Búsqueda de tareas a cada tecla.
	$effect(() => {
		const raw = query.trim();
		void (async () => {
			const app = await nexus();
			if (app.isErr()) return;
			searching = true;
			const found = await app.value.tasks.search.execute(raw === '' ? 'is:open' : raw);
			if (raw !== query.trim()) return;
			searching = false;
			tasks = found.isOk() ? found.value.slice(0, 8) : [];
			selected = 0;
		})();
	});

	$effect(() => {
		if (open) {
			query = '';
			error = null;
			queueMicrotask(() => input?.focus());
		}
	});

	async function choose(item: Item, how: 'open' | 'timer' | 'plan') {
		const failure =
			item.task === null || how === 'open'
				? await item.run()
				: how === 'timer'
					? await toggleTaskTimer(item.task.id.value)
					: await planForDay([item.task.id.value], null);
		if (failure !== null) {
			error = errorMessage(failure);
			return;
		}
		open = false;
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			open = false;
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			selected = Math.min(selected + 1, items.length - 1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			selected = Math.max(selected - 1, 0);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const item = items[selected];
			if (item !== undefined) void choose(item, event.ctrlKey || event.metaKey ? 'timer' : event.altKey ? 'plan' : 'open');
		}
	}
</script>

{#if open}
	<div class="nx-scrim-in fixed inset-0 z-50 flex items-start justify-center bg-scrim pt-24" role="presentation" onclick={() => (open = false)}>
		<div
			class="nx-palette-in w-[640px] max-w-[90vw] overflow-hidden rounded-lg border border-border bg-elevated text-xs shadow-2"
			role="dialog"
			aria-label="Command Palette"
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={() => {}}
			data-testid="palette"
		>
			<input
				bind:this={input}
				bind:value={query}
				onkeydown={onKeydown}
				placeholder="Busca tareas (#42, repo:acme/api, status:&quot;In Progress&quot;) o escribe un comando…"
				class="h-12 w-full border-b border-border bg-transparent px-4 text-[15px] text-text outline-none placeholder:text-text-3"
				data-testid="palette-input"
			/>
			<ul class="max-h-80 overflow-y-auto py-1">
				{#if searching && tasks.length === 0}
					{#each [0, 1, 2] as i (i)}
						<li class="flex items-center gap-3 px-4 py-2" data-testid="palette-loading"><div class="nx-skeleton h-3.5 flex-1"></div><div class="nx-skeleton h-3 w-16"></div></li>
					{/each}
				{/if}
				{#each items as item, i (item.id)}
					<li>
						<button
							type="button"
							class="flex w-full items-center gap-3 px-4 py-1.5 text-left {i === selected ? 'bg-hover text-text' : 'text-text-2'}"
							onclick={() => choose(item, 'open')}
							onmouseenter={() => (selected = i)}
							data-testid={item.task === null ? 'palette-command' : 'palette-task'}
							data-selected={i === selected}
						>
							<span class="flex-1 truncate">{item.label}</span>
							<span class="shrink-0 text-text-3">{item.hint}</span>
						</button>
					</li>
				{/each}
			</ul>
			<p class="border-t border-border px-4 py-2 text-text-3">
				Enter abrir · Ctrl+Enter cronómetro · Alt+Enter planificar hoy · Esc cerrar
			</p>
			{#if error !== null}
				<p class="px-4 pb-2 text-err" role="alert" data-testid="palette-error">{error}</p>
			{/if}
		</div>
	</div>
{/if}
