<script lang="ts">
	/**
	 * App-wide tooltips with the design's look (WebKitGTK's native ones don't
	 * follow it and are slow to appear). An element asks for one with `data-
	 * tip`: every button and link has one, explaining what it does. Shows on
	 * mouse hover and also on keyboard focus (Tab).
	 */
	const DELAY_MS = 350;
	const GAP = 6;

	let text = $state<string | null>(null);
	let pos = $state({ x: 0, y: 0, below: false });
	let target: Element | null = null;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let bubble = $state<HTMLElement | null>(null);
	/** Was the last input the keyboard? So focusing with Tab shows the tooltip and a click does not. */
	let keyboard = false;

	function tipOf(el: Element): string | null {
		const tip = el.getAttribute('data-tip');
		return tip !== null && tip.trim() !== '' ? tip : null;
	}

	function holderOf(node: EventTarget | null): Element | null {
		if (!(node instanceof Element)) return null;
		const el = node.closest('[data-tip]');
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

	// Keep it inside the window horizontally.
	$effect(() => {
		if (bubble === null || text === null) return;
		const r = bubble.getBoundingClientRect();
		const overflowRight = r.right - (window.innerWidth - 8);
		// Use margin-left: centring uses `translate` and must not be overridden.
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
		if (el !== null && keyboard) show(el, 0);
	}}
	onfocusout={hide}
	onpointerdown={() => {
		keyboard = false;
		hide();
	}}
	onkeydown={(e) => {
		keyboard = true;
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
