// While somebody plays with their fingers the page itself stays where it is: it does not scroll,
// zoom, mark text, open a menu after a long press or bounce at its edges. What belongs to the
// phone and not to the page, as the swipe back from the very edge, no page can take away.

/** Inside these a finger scrolls or pulls a slider as ever. */
const OWN = '.munich-panel, .munich-notice, a, input';
const PLAYS = 'munich-plays';

export function holdStill(host: HTMLElement, signal: AbortSignal): void {
	const root = document.documentElement;
	root.classList.add(PLAYS);
	signal.addEventListener('abort', () => root.classList.remove(PLAYS));
	const on = { signal, passive: false };
	const never = (e: Event) => e.preventDefault();
	const ours = (e: Event) => {
		if (!(e.target as Element | null)?.closest?.(OWN)) e.preventDefault();
	};
	// Safari has its own words for a pinch and zooms the page even where it was told not to.
	for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
		document.addEventListener(name, never, on);
	host.addEventListener('touchmove', ours, on);
	for (const name of ['contextmenu', 'selectstart', 'dragstart'])
		host.addEventListener(name, ours, on);
	// A second finger on a slider would still zoom the page.
	const pair = (e: TouchEvent) => e.touches.length > 1 && e.cancelable && e.preventDefault();
	document.addEventListener('touchmove', pair, on);
	// Without this a touch on the picture ends as a click, a magnifying glass or a double tap.
	for (const part of host.querySelectorAll('canvas, .munich-stick'))
		part.addEventListener('touchstart', never, on);
}
