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
