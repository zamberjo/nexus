/** How far the detail scrolls with a key: a few lines, almost a screen (so a couple of lines stay as reference) or all the way. */
export type ScrollStep = 'line-up' | 'line-down' | 'page-up' | 'page-down' | 'start' | 'end';

const LINE_PX = 64;
const PAGE_RATIO = 0.9;

export function scrollTarget(box: Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>, step: ScrollStep): number {
	const max = Math.max(0, box.scrollHeight - box.clientHeight);
	const page = box.clientHeight * PAGE_RATIO;
	const target = { 'line-up': box.scrollTop - LINE_PX, 'line-down': box.scrollTop + LINE_PX, 'page-up': box.scrollTop - page, 'page-down': box.scrollTop + page, start: 0, end: max }[step];
	return Math.min(Math.max(target, 0), max);
}

/** The closest ancestor that scrolls vertically: the drawer or the full-screen page. */
export function scrollParent(element: HTMLElement | null): HTMLElement | null {
	for (let el = element?.parentElement ?? null; el !== null; el = el.parentElement) {
		if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
	}
	return null;
}
