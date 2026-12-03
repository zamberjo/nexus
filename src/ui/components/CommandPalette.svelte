<script lang="ts">
	import { goto } from '$app/navigation';
	import { ArrowRight, Check, CornerDownLeft } from '@lucide/svelte';
	import type { AppError } from '#core/shared/errors';
	import type { Task } from '#core/domain/task/task';
	import type { KanbanColumn } from '#core/domain/task/kanban-column';
	import { nexus } from '../nexus';
	import { errorMessage } from '../error-message';
	import { formatMinutes, parseDuration } from '../format';
	import { preferences } from '../preferences.svelte';
	import { columnTone } from '../tones';
	import { assignTask, createTask, moveTask, openOnGitHub, planForDay, setEstimate, toggleTaskTimer } from '../task-actions';
	import { syncAllProjects } from '../sync-status.svelte';
	import { openTask } from '../drawer';
	import { timer, toggleTimer } from '../timer.svelte';
	import { setTheme, theme } from '../theme.svelte';
	import Kbd from './Kbd.svelte';

	// Ctrl+K: buscar tareas (#42, repo:, status:, is:open), actuar sobre ellas sin ratón y navegar.
	let { open = $bindable(), onHelp = null }: { open: boolean; onHelp?: (() => void) | null } = $props();

	type ItemKind = 'task' | 'action' | 'command' | 'option';
	interface Item {
		readonly id: string;
		readonly kind: ItemKind;
		readonly label: string;
		readonly hint: string;
		readonly task: Task | null;
		readonly checked?: boolean;
		readonly tone?: string;
		/** `'keep-open'`: la acción abre un submenú y la paleta sigue abierta. */
		readonly run: () => Promise<AppError | null | 'keep-open'>;
	}
	/** Submenú abierto sobre una tarea (mover, asignar, estimar). */
	type Mode = { kind: 'root' } | { kind: 'move' | 'assign' | 'estimate'; task: Task };

	let mode = $state<Mode>({ kind: 'root' });
	let query = $state('');
	let tasks = $state<readonly Task[]>([]);
	let selected = $state(0);
	let searching = $state(false);
	let error = $state<string | null>(null);
	let input = $state<HTMLInputElement | null>(null);
	let columnsByConfig = $state<Record<string, readonly KanbanColumn[]>>({});
	let people = $state<readonly string[]>([]);

	const nav = (path: string) => async () => {
		await goto(path);
		return null;
	};
	const done = (action: () => Promise<unknown>) => async () => {
		await action();
		return null;
	};

	const commands = $derived.by((): Item[] => {
		const list: Item[] = [
			{ id: 'go-today', kind: 'command', label: 'Ir a Hoy', hint: 'Alt+1', task: null, run: nav('/') },
			{ id: 'go-inbox', kind: 'command', label: 'Ir a Bandeja', hint: 'Alt+2', task: null, run: nav('/inbox') },
			{ id: 'go-kanban', kind: 'command', label: 'Ir a Kanban', hint: 'Alt+3', task: null, run: nav('/kanban') },
			{ id: 'go-settings', kind: 'command', label: 'Ir a Ajustes', hint: 'Ctrl+,', task: null, run: nav('/settings') },
			{
				id: 'theme',
				kind: 'command',
				label: theme.resolved === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro',
				hint: '',
				task: null,
				run: done(() => setTheme(theme.resolved === 'dark' ? 'light' : 'dark'))
			},
			{ id: 'sync', kind: 'command', label: 'Sincronizar con GitHub', hint: '', task: null, run: done(syncAllProjects) },
			{ id: 'timer', kind: 'command', label: timer.running === null ? 'Reanudar cronómetro' : 'Pausar cronómetro', hint: 'Ctrl+.', task: null, run: toggleTimer },
			{
				id: 'help',
				kind: 'command',
				label: 'Atajos de teclado',
				hint: '?',
				task: null,
				run: async () => {
					onHelp?.();
					return null;
				}
			}
		];
		const title = query.trim();
		if (title.length > 0 && !title.includes(':') && !title.startsWith('#')) {
			list.push({
				id: 'create',
				kind: 'command',
				label: `Crear tarea «${title}»`,
				hint: 'Shift+↵',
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

	/** Acciones sobre la primera tarea encontrada (la que el diseño llama «Acciones sobre …»). */
	const actions = $derived.by((): Item[] => {
		const task = tasks[0];
		if (task === undefined || query.trim() === '') return [];
		const list: Item[] = [
			{ id: 'a-open', kind: 'action', label: 'Abrir en el drawer', hint: '↵', task, run: done(() => openTask(task.id.value)) },
			{ id: 'a-timer', kind: 'action', label: 'Cronometrar', hint: 'Ctrl+↵', task, run: () => toggleTaskTimer(task.id.value) },
			{ id: 'a-plan', kind: 'action', label: 'Planificar para hoy', hint: 'Alt+↵', task, run: () => planForDay([task.id.value], null) }
		];
		if (task.github?.projectConfigId) list.push({ id: 'a-move', kind: 'action', label: 'Mover a columna…', hint: '', task, run: enter('move', task) });
		if (task.github !== null) list.push({ id: 'a-assign', kind: 'action', label: 'Asignar a…', hint: '', task, run: enter('assign', task) });
		if (task.github !== null) list.push({ id: 'a-github', kind: 'action', label: 'Abrir en GitHub', hint: 'o', task, run: () => openOnGitHub(task.id.value) });
		list.push({ id: 'a-estimate', kind: 'action', label: 'Estimar…', hint: 'e', task, run: enter('estimate', task) });
		return list;
	});

	/** Opciones del submenú abierto. */
	const options = $derived.by((): Item[] => {
		if (mode.kind === 'root') return [];
		const task = mode.task;
		const needle = query.trim().toLowerCase();
		if (mode.kind === 'move') {
			const columns = task.github?.projectConfigId ? (columnsByConfig[task.github.projectConfigId] ?? []) : [];
			return columns
				.filter((c) => needle === '' || c.name.toLowerCase().includes(needle))
				.map((c) => ({
					id: `move-${c.optionId}`,
					kind: 'option' as const,
					label: c.name,
					hint: '',
					task,
					tone: columnTone(c.name),
					checked: task.kanbanColumn?.equals(c) ?? false,
					run: () =>
						moveTask(task.id.value, c.optionId, task.kanbanColumn === null ? null : { fromOptionId: task.kanbanColumn.optionId, toName: c.name })
				}));
		}
		if (mode.kind === 'assign') {
			const current = task.details.assignees;
			return people
				.filter((login) => needle === '' || login.toLowerCase().includes(needle))
				.map((login) => ({
					id: `assign-${login}`,
					kind: 'option' as const,
					label: `@${login}`,
					hint: current.includes(login) ? 'quitar' : 'asignar',
					task,
					checked: current.includes(login),
					run: () => assignTask(task.id.value, current.includes(login) ? current.filter((l) => l !== login) : [...current, login])
				}));
		}
		// Lo escrito: minutos (`90`) u horas (`1h30`, `1,5h`).
		const typed = parseDuration(query);
		const presets: [string, number | null][] = [...preferences.value.estimatePresetsMinutes.map((m): [string, number] => [formatMinutes(m), m]), ['Sin estimar', null]];
		const list: Item[] = presets.map(([label, minutes]) => ({
			id: `est-${label}`,
			kind: 'option',
			label,
			hint: '',
			task,
			checked: (task.estimate?.minutes ?? null) === minutes,
			run: () => setEstimate(task.id.value, minutes === null ? '' : String(minutes))
		}));
		if (typed !== null) {
			list.unshift({ id: 'est-typed', kind: 'option', label: `${typed} minutos (${formatMinutes(typed)})`, hint: '↵', task, run: () => setEstimate(task.id.value, String(typed)) });
		}
		return list;
	});

	const items = $derived<Item[]>(
		mode.kind !== 'root'
			? options
			: [
					...tasks.map((task) => ({
						id: `task-${task.id.value}`,
						kind: 'task' as const,
						label: task.title.value,
						hint: task.github?.issue.toString() ?? 'local',
						task,
						run: done(() => openTask(task.id.value))
					})),
					...actions,
					...commands
				]
	);

	function enter(kind: 'move' | 'assign' | 'estimate', task: Task) {
		return async (): Promise<AppError | null | 'keep-open'> => {
			const app = await nexus();
			if (app.isErr()) return app.error;
			if (kind === 'move') {
				const configs = await app.value.github.projects.configured.execute();
				if (configs.isOk()) columnsByConfig = Object.fromEntries(configs.value.map((c) => [c.id.value, c.columns]));
			}
			if (kind === 'assign') {
				const inbox = await app.value.tasks.inbox.execute();
				const connection = await app.value.github.connection.execute();
				const known = inbox.isOk() ? inbox.value.tasks.flatMap((t) => [...t.details.assignees]) : [];
				const me = connection.isOk() && connection.value.status === 'connected' ? [connection.value.account.login] : [];
				people = [...new Set([...me, ...task.details.assignees, ...known])];
			}
			mode = { kind, task };
			query = '';
			selected = 0;
			return 'keep-open';
		};
	}

	// Búsqueda de tareas a cada tecla (solo en el modo principal).
	$effect(() => {
		const raw = query.trim();
		if (mode.kind !== 'root') return;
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
			mode = { kind: 'root' };
			query = '';
			error = null;
			queueMicrotask(() => input?.focus());
		}
	});

	async function choose(item: Item, how: 'open' | 'timer' | 'plan' | 'create') {
		const create = how === 'create' ? commands.find((c) => c.id === 'create') : undefined;
		const failure =
			create !== undefined
				? await create.run()
				: item.kind !== 'task' || how === 'open'
					? await item.run()
					: how === 'timer'
						? await toggleTaskTimer(item.task!.id.value)
						: await planForDay([item.task!.id.value], null);
		if (failure === 'keep-open') {
			queueMicrotask(() => input?.focus());
			return;
		}
		if (failure !== null) {
			error = errorMessage(failure);
			return;
		}
		open = false;
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			if (mode.kind !== 'root') {
				mode = { kind: 'root' };
				query = '';
			} else open = false;
		} else if (event.key === 'Backspace' && query === '' && mode.kind !== 'root') {
			event.preventDefault();
			mode = { kind: 'root' };
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			selected = Math.min(selected + 1, items.length - 1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			selected = Math.max(selected - 1, 0);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const item = items[selected];
			if (event.shiftKey && mode.kind === 'root') void choose(item ?? commands[0]!, 'create');
			else if (item !== undefined) void choose(item, event.ctrlKey || event.metaKey ? 'timer' : event.altKey ? 'plan' : 'open');
		}
	}

	const TEST_ID: Record<ItemKind, string> = { task: 'palette-task', action: 'palette-action', command: 'palette-command', option: 'palette-option' };
	const MODE_LABEL = { move: 'Mover a columna', assign: 'Asignar a', estimate: 'Estimar' } as const;
	const sectionOf = (kind: ItemKind) => (kind === 'task' ? 'Tareas' : kind === 'action' ? 'Acciones' : kind === 'command' ? 'Navegación y comandos' : '');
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
			data-mode={mode.kind}
		>
			<div class="flex items-center gap-2 border-b border-border px-4">
				{#if mode.kind !== 'root'}
					<span class="inline-flex h-6 flex-none items-center gap-1 rounded-md bg-active px-2 text-[12px] font-medium" data-testid="palette-mode"
						>{MODE_LABEL[mode.kind]} <ArrowRight size={12} strokeWidth={2} aria-hidden="true" /> <span class="max-w-40 truncate text-text-2">{mode.task.title.value}</span></span
					>
				{/if}
				<input
					bind:this={input}
					bind:value={query}
					onkeydown={onKeydown}
					placeholder={mode.kind === 'root'
						? 'Busca tareas (#42, repo:acme/api, status:"In Progress") o escribe un comando…'
						: mode.kind === 'estimate'
							? 'Minutos, o elige una opción…'
							: 'Filtrar…'}
					class="h-12 min-w-0 flex-1 bg-transparent text-[15px] text-text outline-none placeholder:text-text-3"
					data-testid="palette-input"
				/>
			</div>
			<ul class="max-h-96 overflow-y-auto py-1">
				{#if searching && tasks.length === 0 && mode.kind === 'root'}
					{#each [0, 1, 2] as i (i)}
						<li class="flex items-center gap-3 px-4 py-2" data-testid="palette-loading"><div class="nx-skeleton h-3.5 flex-1"></div><div class="nx-skeleton h-3 w-16"></div></li>
					{/each}
				{/if}
				{#each items as item, i (item.id)}
					{#if mode.kind === 'root' && (i === 0 || items[i - 1]!.kind !== item.kind)}
						<li class="px-4 pt-2 pb-1 text-[11px] font-medium text-text-3">
							{item.kind === 'action' ? `Acciones sobre «${item.task?.title.value ?? ''}»` : sectionOf(item.kind)}
						</li>
					{/if}
					<li>
						<button data-tip={item.hint === '' ? item.label : `${item.label} (${item.hint})`}
							type="button"
							class="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] {i === selected ? 'bg-active text-text' : 'text-text-2'}"
							onclick={() => choose(item, 'open')}
							onmouseenter={() => (selected = i)}
							data-testid={TEST_ID[item.kind]}
							data-selected={i === selected}
							data-value={item.label}
						>
							{#if item.kind === 'option'}
								<span class="inline-flex w-4 flex-none justify-center text-accent">{#if item.checked}<Check size={14} strokeWidth={2.25} />{/if}</span>
								{#if item.tone}<span class="size-[7px] flex-none rounded-full" style="background: {item.tone}" aria-hidden="true"></span>{/if}
							{/if}
							<span class="flex-1 truncate">{item.label}</span>
							{#if item.hint !== ''}<span class="num flex-none text-[11px] text-text-3">{item.hint}</span>{/if}
						</button>
					</li>
				{:else}
					{#if mode.kind !== 'root'}<li class="px-4 py-3 text-text-3" data-testid="palette-empty">Nada que elegir aquí.</li>{/if}
				{/each}
			</ul>
			<p class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 text-[11.5px] text-text-3">
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['↑', '↓']} /> navegar</span>
				<span class="inline-flex items-center gap-1.5"><CornerDownLeft size={12} strokeWidth={2} aria-hidden="true" /> {mode.kind === 'root' ? 'abrir' : 'aplicar'}</span>
				{#if mode.kind === 'root'}
					<span class="inline-flex items-center gap-1.5"><Kbd keys={['Ctrl', '↵']} /> cronometrar</span>
					<span class="inline-flex items-center gap-1.5"><Kbd keys={['Alt', '↵']} /> planificar hoy</span>
				{/if}
				<span class="inline-flex items-center gap-1.5"><Kbd keys={['Esc']} /> {mode.kind === 'root' ? 'cerrar' : 'volver'}</span>
			</p>
			{#if error !== null}
				<p class="px-4 pb-2 text-err" role="alert" data-testid="palette-error">{error}</p>
			{/if}
		</div>
	</div>
{/if}
