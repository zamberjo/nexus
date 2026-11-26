<script lang="ts">
	import { onMount } from 'svelte';
	import type { Task } from '#core/domain/task/task';
	import { nexus } from '../ui/nexus';

	// Placeholder: comprueba que la webview llega a SQLite a través del core.
	// La UI keyboard-first (Command Palette, Hoy, Kanban) llega en el Hito 4.
	let status = $state('abriendo la base de datos…');
	let openTasks = $state<readonly Task[]>([]);

	onMount(async () => {
		const app = await nexus();
		if (app.isErr()) {
			status = `sin base de datos: ${app.error.message}`;
			return;
		}
		const view = await app.value.planning.dayView.execute(null);
		status = view.match({
			ok: (v) => `hoy ${v.date.iso} · ${v.tasks.length} tareas · ${v.usage.capacity.format()} de capacidad`,
			err: (e) => e.message
		});
		// Provisional hasta la vista Hoy del Hito 4: deja ver lo que trae la sincronización.
		(await app.value.tasks.search.execute('is:open')).match({
			ok: (tasks) => {
				openTasks = tasks;
			},
			err: (e) => {
				status = e.message;
			}
		});
	});
</script>

<main class="grid min-h-screen place-items-center bg-neutral-950 font-mono text-neutral-300">
	<div class="text-center">
		<h1 class="text-3xl font-semibold tracking-tight text-neutral-100">nexus</h1>
		<p class="mt-2 text-sm text-neutral-500">issues · pull requests · tiempo real</p>
		<p class="mt-6 text-xs text-neutral-400" data-testid="db-status">{status}</p>
		{#if openTasks.length > 0}
			<ul class="mx-auto mt-8 w-[36rem] max-w-full space-y-1 text-left text-xs" data-testid="open-tasks">
				{#each openTasks as task (task.id.value)}
					<li class="flex gap-3 text-neutral-400" data-testid="task-row">
						<span class="w-28 shrink-0 truncate text-neutral-600" data-testid="task-issue">{task.github?.issue.toString() ?? 'local'}</span>
						<span class="flex-1 truncate text-neutral-200" data-testid="task-title">{task.title.value}</span>
						<span class="shrink-0 text-neutral-500" data-testid="task-column">{task.kanbanColumn?.name ?? ''}</span>
					</li>
				{/each}
			</ul>
		{/if}
		<p class="mt-8 text-xs"><a href="/settings" class="text-neutral-500 hover:text-neutral-200" data-testid="nav-settings">ajustes</a></p>
		<p class="mt-4 text-xs text-neutral-600"><kbd class="rounded border border-neutral-700 px-1.5 py-0.5">Ctrl</kbd> + <kbd class="rounded border border-neutral-700 px-1.5 py-0.5">K</kbd> — próximamente</p>
	</div>
</main>
