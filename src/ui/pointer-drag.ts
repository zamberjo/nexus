/**
 * Arrastrar y soltar con eventos de puntero. El drag & drop de HTML5 no sirve
 * en la app de escritorio: en Linux, el gestor nativo de Tauri se queda con
 * los eventos de arrastre antes de que lleguen a la página. Con el puntero
 * funciona igual en todas partes y se prueba con acciones reales de WebDriver.
 *
 * `dragSource` marca lo que se arrastra (con el id que se entrega al soltar) y
 * `dropZone` dónde se suelta. El arrastre empieza al mover más de unos píxeles
 * con el botón pulsado; un clic sin mover sigue siendo un clic. Esc lo cancela.
 */

interface DragSourceParams {
	readonly id: string;
	/** `false` desactiva el arrastre (p. ej. una fila fuera del plan). */
	readonly enabled?: boolean;
}

interface DropZoneParams {
	readonly onDrop: (id: string) => void;
	/** No aceptar este id (p. ej. soltar una fila sobre sí misma). */
	readonly accepts?: (id: string) => boolean;
}

const THRESHOLD_PX = 6;
const zones = new Map<Element, DropZoneParams>();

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
		const params = zones.get(zone);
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
	// El clic que sigue a soltar no debe abrir el enlace que había debajo del puntero.
	window.addEventListener('click', swallow, { capture: true, once: true });
	setTimeout(() => window.removeEventListener('click', swallow, true), 0);
	if (drop && zone !== null) zones.get(zone)?.onDrop(d.id);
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

/** Lo que se puede arrastrar. */
export function dragSource(node: HTMLElement, params: DragSourceParams) {
	let current = params;
	const apply = () => {
		if (current.enabled === false) node.removeAttribute('data-drag-source');
		else node.setAttribute('data-drag-source', 'true');
	};
	const onDown = (e: PointerEvent) => {
		if (current.enabled === false || e.button !== 0 || drag !== null) return;
		// Los controles de dentro (botones, campos, selects) se usan, no arrastran.
		if ((e.target as Element).closest('button, input, select, textarea') !== null) return;
		drag = { id: current.id, source: node, startX: e.clientX, startY: e.clientY, started: false, ghost: null, over: null, offsetX: 0, offsetY: 0 };
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('keydown', onKey, true);
	};
	// Que el navegador no empiece su propio arrastre de enlaces o texto.
	const onNativeDrag = (e: DragEvent) => e.preventDefault();
	apply();
	node.addEventListener('pointerdown', onDown);
	node.addEventListener('dragstart', onNativeDrag);
	return {
		update(next: DragSourceParams) {
			current = next;
			apply();
		},
		destroy() {
			node.removeEventListener('pointerdown', onDown);
			node.removeEventListener('dragstart', onNativeDrag);
			if (drag?.source === node) finish(false);
		}
	};
}

/** Dónde se puede soltar. Mientras algo pasa por encima lleva `data-drop-over="true"`. */
export function dropZone(node: HTMLElement, params: DropZoneParams) {
	zones.set(node, params);
	node.setAttribute('data-drop-zone', 'true');
	return {
		update(next: DropZoneParams) {
			zones.set(node, next);
		},
		destroy() {
			zones.delete(node);
		}
	};
}
