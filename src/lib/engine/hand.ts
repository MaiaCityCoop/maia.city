// A hand on the picture of a film: a click plays and pauses it, a drag or a sideways scroll moves it
// forward and back.
import type { Clock } from './clock.svelte';

/** Seconds of the film from one side of the picture to the other. */
const WIDE = 60;
/** Pixels a click may slip. */
const SLIP = 6;
/** Milliseconds after the last scroll until the film goes on. */
const RESTS = 250;

type Moves = Pick<Clock, 'second' | 'playing' | 'go'>;

/** What the space bar already does something in: text, and a control. */
const TEXT = 'textarea, select, [contenteditable], input:not([type=range])';
const CONTROL = 'button, a, summary';
const near = (e: Event, all: string) => (e.target as Element | null)?.closest?.(all) ?? null;

/** The space bar plays and pauses, wherever on the page the focus is. A control that was clicked
 * keeps the focus, and there it is still the film that is meant; one that was reached by keyboard
 * is pressed. The browser does not say which: once a key is down it calls both the second. */
export function space(clock: Pick<Clock, 'playing'>) {
	let clicked: Element | null = null;
	return {
		onpointerdown(e: Event) {
			clicked = near(e, CONTROL);
		},
		onkeydown(e: KeyboardEvent) {
			if (e.key === 'Tab') clicked = null;
			if (e.key !== ' ' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
			const control = near(e, CONTROL);
			if (near(e, TEXT) || (control && control !== clicked)) return;
			// It would scroll the page, or press what was clicked.
			e.preventDefault();
			if (!e.repeat) clock.playing = !clock.playing;
		}
	};
}

export const hand = (clock: Moves) => (node: HTMLElement) => {
	let held: { x: number; second: number } | null = null;
	/** While it is moved the film stands; this is whether it goes on after. */
	let goes: boolean | null = null;
	let slid = false;
	let rest: ReturnType<typeof setTimeout> | undefined;
	const per = () => WIDE / Math.max(node.clientWidth, 1);
	const stand = () => {
		goes ??= clock.playing;
		clock.playing = false;
	};
	const on = () => {
		if (goes !== null) clock.playing = goes;
		goes = null;
	};
	const does = {
		pointerdown(e: PointerEvent) {
			if (e.button) return;
			held = { x: e.clientX, second: clock.second };
			slid = false;
			node.setPointerCapture(e.pointerId);
		},
		pointermove(e: PointerEvent) {
			if (!held || (!slid && Math.abs(e.clientX - held.x) < SLIP)) return;
			slid = true;
			stand();
			clock.go(held.second + (e.clientX - held.x) * per());
		},
		pointerup() {
			held = null;
			if (slid) on();
		},
		/** The page took the finger, to scroll. */
		pointercancel() {
			held = null;
			on();
		},
		click() {
			if (!slid) clock.playing = !clock.playing;
			slid = false;
		},
		wheel(e: WheelEvent) {
			if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
			e.preventDefault();
			stand();
			clock.go(clock.second + e.deltaX * per());
			clearTimeout(rest);
			rest = setTimeout(on, RESTS);
		}
	};
	const all = Object.entries(does) as [string, EventListener][];
	for (const [type, act] of all) node.addEventListener(type, act, { passive: false });
	return () => {
		clearTimeout(rest);
		for (const [type, act] of all) node.removeEventListener(type, act);
	};
};
