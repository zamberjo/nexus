import type { Attachment } from 'svelte/attachments';

/**
 * Drag and drop with pointer events. HTML5 drag & drop does not work in the
 * desktop app: on Linux, Tauri's native drag handler grabs the drag events
 * before they reach the page. Pointer events behave the same everywhere and
 * can be tested with real WebDriver actions.
 *
 * `dragSource` marks what is dragged (with the id handed over on drop) and
 * `dropZone` where it is dropped. The drag starts after moving more than a few
 * pixels with the button held; a click without moving is still a click. Esc
 * cancels it.
 *
 * Both are attachments that take their parameters as a getter, read when a drag
 * starts and when it ends. Reading them in the attachment body would recreate it
 * every time a screen reloads its tasks, and a background sync would cancel
 * the drag in progress.
 */

interface DragSourceParams {
	readonly id: string;
	/** `false` disables dragging (e.g. a row outside the plan). */
	readonly enabled?: boolean;
}

interface DropZoneParams {
	readonly onDrop: (id: string) => void;
	/** Reject this id (e.g. dropping a row onto itself). */
	readonly accepts?: (id: string) => boolean;
}

const THRESHOLD_PX = 6;
const zones = new Map<Element, () => DropZoneParams>();

interface Drag {
	readonly id: string;
	readonly source: HTMLElement;
	readonly startX: number;
	readonly startY: number;
	started: boolean;
	ghost: HTMLElement | null;
	over: Element | null;
	offsetX: number;
	offsetY: number;
}

let drag: Drag | null = null;

function zoneAt(x: number, y: number, id: string): Element | null {
	let el = document.elementFromPoint(x, y);
	while (el !== null) {
		const zone = el.closest('[data-drop-zone]');
		if (zone === null) return null;
		const params = zones.get(zone)?.();
		if (params !== undefined && (params.accepts?.(id) ?? true)) return zone;
		el = zone.parentElement;
	}
	return null;
}

function setOver(zone: Element | null) {
	if (drag === null || drag.over === zone) return;
	drag.over?.removeAttribute('data-drop-over');
	zone?.setAttribute('data-drop-over', 'true');
	drag.over = zone;
}

function start(d: Drag, x: number, y: number) {
	d.started = true;
	const rect = d.source.getBoundingClientRect();
	d.offsetX = x - rect.left;
	d.offsetY = y - rect.top;
	const ghost = d.source.cloneNode(true) as HTMLElement;
	ghost.removeAttribute('data-testid');
	ghost.querySelectorAll('[data-testid]').forEach((n) => n.removeAttribute('data-testid'));
	Object.assign(ghost.style, {
		position: 'fixed',
		left: '0',
		top: '0',
		width: `${rect.width}px`,
		pointerEvents: 'none',
		opacity: '0.85',
		zIndex: '70',
		boxShadow: 'var(--nx-shadow-2)',
		transform: `translate(${x - d.offsetX}px, ${y - d.offsetY}px) rotate(1.5deg)`
	});
	ghost.setAttribute('aria-hidden', 'true');
	document.body.appendChild(ghost);
	d.ghost = ghost;
	d.source.setAttribute('data-dragging', 'true');
	document.documentElement.setAttribute('data-dragging', 'true');
}

function finish(drop: boolean) {
	const d = drag;
	drag = null;
	window.removeEventListener('pointermove', onMove);
	window.removeEventListener('pointerup', onUp);
	window.removeEventListener('keydown', onKey, true);
	if (d === null) return;
	d.ghost?.remove();
	d.source.removeAttribute('data-dragging');
	document.documentElement.removeAttribute('data-dragging');
	const zone = d.over;
	zone?.removeAttribute('data-drop-over');
	if (!d.started) return;
	// The click that follows the drop must not open the link that was under the pointer.
	window.addEventListener('click', swallow, { capture: true, once: true });
	setTimeout(() => window.removeEventListener('click', swallow, true), 0);
	if (drop && zone !== null) zones.get(zone)?.().onDrop(d.id);
}

function swallow(e: Event) {
	e.preventDefault();
	e.stopPropagation();
}

function onMove(e: PointerEvent) {
	if (drag === null) return;
	if (!drag.started) {
		if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < THRESHOLD_PX) return;
		start(drag, e.clientX, e.clientY);
	}
	e.preventDefault();
	if (drag.ghost !== null) drag.ghost.style.transform = `translate(${e.clientX - drag.offsetX}px, ${e.clientY - drag.offsetY}px) rotate(1.5deg)`;
	setOver(zoneAt(e.clientX, e.clientY, drag.id));
}

function onUp(e: PointerEvent) {
	if (drag?.started) setOver(zoneAt(e.clientX, e.clientY, drag.id));
	finish(true);
}

function onKey(e: KeyboardEvent) {
	if (e.key !== 'Escape' || drag === null) return;
	e.preventDefault();
	e.stopPropagation();
	finish(false);
}

/** Something that can be dragged. */
export function dragSource(params: () => DragSourceParams): Attachment<HTMLElement> {
	return (node) => {
		$effect(() => {
			if (params().enabled === false) node.removeAttribute('data-drag-source');
			else node.setAttribute('data-drag-source', 'true');
		});
		const onDown = (e: PointerEvent) => {
			const { id, enabled } = params();
			if (enabled === false || e.button !== 0 || drag !== null) return;
			// Controls inside (buttons, fields, selects) are used, not dragged.
			if ((e.target as Element).closest('button, input, select, textarea') !== null) return;
			drag = { id, source: node, startX: e.clientX, startY: e.clientY, started: false, ghost: null, over: null, offsetX: 0, offsetY: 0 };
			window.addEventListener('pointermove', onMove);
			window.addEventListener('pointerup', onUp);
			window.addEventListener('keydown', onKey, true);
		};
		// Stop the browser from starting its own link or text drag.
		const onNativeDrag = (e: DragEvent) => e.preventDefault();
		node.addEventListener('pointerdown', onDown);
		node.addEventListener('dragstart', onNativeDrag);
		return () => {
			node.removeEventListener('pointerdown', onDown);
			node.removeEventListener('dragstart', onNativeDrag);
			if (drag?.source === node) finish(false);
		};
	};
}

/** Where something can be dropped. While something hovers over it, it carries `data-drop-over="true"`. */
export function dropZone(params: () => DropZoneParams): Attachment<HTMLElement> {
	return (node) => {
		zones.set(node, params);
		node.setAttribute('data-drop-zone', 'true');
		return () => {
			zones.delete(node);
		};
	};
}
