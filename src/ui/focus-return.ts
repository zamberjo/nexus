/**
 * Remembers what had focus when a modal opens and gives it back when the
 * modal closes, unless something the modal did (opening a task, say) has
 * already moved focus somewhere else.
 */
export function rememberFocus(modal: () => HTMLElement | null): () => void {
	const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
	return () => {
		const now = document.activeElement;
		const focusIsLost = now === null || now === document.body || (modal()?.contains(now) ?? false);
		if (previous !== null && previous.isConnected && focusIsLost) previous.focus();
	};
}
