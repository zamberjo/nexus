/**
 * Bumped whenever data that other screens show changes (a sync, a palette
 * action, the timer). Views read `dataVersion.value` in an `$effect` and
 * reload.
 */
export const dataVersion = $state({ value: 0 });

export function notifyDataChanged(): void {
	dataVersion.value++;
}
