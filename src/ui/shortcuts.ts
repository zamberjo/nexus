/** A key combination: `ctrl+k`, `alt+1`, `ctrl+.`, `j`, `alt+arrowup`... */
export type Shortcut = string;

/** Normalized keypress, comparable with a `Shortcut`. */
export function shortcutOf(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): Shortcut {
	const parts: string[] = [];
	// Cmd on macOS acts as Ctrl.
	if (event.ctrlKey || event.metaKey) parts.push('ctrl');
	if (event.altKey) parts.push('alt');
	// With symbols Shift is already in the key (`?`); with letters and named keys it is a different shortcut.
	if (event.shiftKey && (event.key.length > 1 || /^[a-z]$/i.test(event.key))) parts.push('shift');
	parts.push(event.key.toLowerCase());
	return parts.join('+');
}

/** Is focus in a field where single keys are text rather than shortcuts? */
export function isTyping(target: EventTarget | null): boolean {
	if (target === null || typeof target !== 'object') return false;
	const el = target as { tagName?: string; isContentEditable?: boolean };
	return el.isContentEditable === true || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

/**
 * Finds the action for a keypress. Combinations with Ctrl or Alt always work;
 * single keys (`j`, `x`) only outside text fields.
 */
export function actionFor<T>(
	bindings: Readonly<Record<Shortcut, T>>,
	event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'target'>
): T | null {
	const combo = shortcutOf(event);
	const action = bindings[combo];
	if (action === undefined) return null;
	const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
	return plain && isTyping(event.target) ? null : action;
}
