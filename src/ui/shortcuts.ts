/** Descripción de una combinación: `ctrl+k`, `alt+1`, `ctrl+.`, `j`, `alt+arrowup`... */
export type Shortcut = string;

/** Representación normalizada de una pulsación, comparable con un `Shortcut`. */
export function shortcutOf(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): Shortcut {
	const parts: string[] = [];
	// Cmd en macOS hace de Ctrl.
	if (event.ctrlKey || event.metaKey) parts.push('ctrl');
	if (event.altKey) parts.push('alt');
	if (event.shiftKey && event.key.length > 1) parts.push('shift');
	parts.push(event.key.toLowerCase());
	return parts.join('+');
}

/** ¿El foco está en un campo donde las teclas sueltas son texto y no atajos? */
export function isTyping(target: EventTarget | null): boolean {
	if (target === null || typeof target !== 'object') return false;
	const el = target as { tagName?: string; isContentEditable?: boolean };
	return el.isContentEditable === true || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

/**
 * Busca la acción de una pulsación. Las combinaciones con Ctrl o Alt
 * funcionan siempre; las teclas sueltas (`j`, `x`) solo fuera de los campos
 * de texto.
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
