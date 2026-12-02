<script lang="ts">
	/**
	 * Tooltips de toda la app, con el aspecto del diseño (los nativos de
	 * WebKitGTK no lo siguen y tardan en salir). Un elemento lo pide con
	 * `data-tip`; los botones y enlaces de solo icono usan su `aria-label`.
	 * Sale al pasar el ratón y también al llegar con el teclado (Tab).
	 */
	const DELAY_MS = 350;
	const GAP = 6;

	let text = $state<string | null>(null);
	let pos = $state({ x: 0, y: 0, below: false });
	let target: Element | null = null;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let bubble = $state<HTMLElement | null>(null);

	/** Texto del tooltip de un elemento, o `null` si no tiene. */
	function tipOf(el: Element): string | null {
		const tip = el.getAttribute('data-tip');
		if (tip !== null && tip.trim() !== '') return tip;
		// Solo icono: el aria-label es lo único que dice qué hace.
		if (el.matches('a[href], button') && (el.textContent ?? '').trim() === '') return el.getAttribute('aria-label');
		return null;
	}

	function holderOf(node: EventTarget | null): Element | null {
		if (!(node instanceof Element)) return null;
		const el = node.closest('[data-tip], a[href][aria-label], button[aria-label]');
		return el !== null && tipOf(el) !== null ? el : null;
	}

	function hide() {
		if (timer !== null) clearTimeout(timer);
		timer = null;
		target = null;
		text = null;
	}

	function show(el: Element, delay: number) {
		if (el === target) return;
		hide();
		target = el;
		timer = setTimeout(() => {
			if (target !== el || !el.isConnected) return;
			const r = el.getBoundingClientRect();
			const below = r.top < 40;
			pos = { x: r.left + r.width / 2, y: below ? r.bottom + GAP : r.top - GAP, below };
			text = tipOf(el);
		}, delay);
	}

	// Que no se salga por los lados de la ventana.
	$effect(() => {
		if (bubble === null || text === null) return;
		const r = bubble.getBoundingClientRect();
		const overflowRight = r.right - (window.innerWidth - 8);
		// Con margin-left: el centrado usa `translate` y no hay que pisarlo.
		if (overflowRight > 0) bubble.style.marginLeft = `${-overflowRight}px`;
		else if (r.left < 8) bubble.style.marginLeft = `${8 - r.left}px`;
	});
</script>

<svelte:window
	onpointerover={(e) => {
		const el = holderOf(e.target);
		if (el === null) hide();
		else show(el, DELAY_MS);
	}}
	onfocusin={(e) => {
		const el = holderOf(e.target);
		if (el !== null && (el as HTMLElement).matches(':focus-visible')) show(el, 0);
	}}
	onfocusout={hide}
	onpointerdown={hide}
	onkeydown={(e) => {
		if (e.key !== 'Tab') hide();
	}}
	onscroll={hide}
	onblur={hide}
/>

{#if text !== null}
	<div
		bind:this={bubble}
		class="pointer-events-none fixed z-[60] max-w-[320px] -translate-x-1/2 rounded-md bg-inv-bg px-2 py-1 text-[11.5px] leading-snug whitespace-pre-line text-inv-text shadow-1 {pos.below ? '' : '-translate-y-full'}"
		style="left: {pos.x}px; top: {pos.y}px"
		role="tooltip"
		data-testid="tooltip"
	>
		{text}
	</div>
{/if}
