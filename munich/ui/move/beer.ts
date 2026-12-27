// What beer does to the picture, as far as the screen has a say in it: a softer canvas, the one
// setting that turns swaying off, and the fair that has to stand when somebody asks to be taken to it.
import { isOpen, runsAt } from '../../engine/wiesn/fest';
import { tab } from '../../engine/wiesn/visit/tab';
import type { World } from '../../film/types';
import { choices } from '../dom';

const KEY = 'munich.sway';
type Sway = 'on' | 'off';

/** Off for whoever has asked the system for less motion, unless they choose otherwise here. */
export function swayFrom(kept: string | null | undefined, still: boolean): Sway {
	return kept === 'on' || kept === 'off' ? kept : still ? 'off' : 'on';
}

export function swayRow(kept: Storage | undefined, still: boolean): HTMLElement {
	const first = swayFrom(kept?.getItem(KEY), still);
	tab.sways = first === 'on';
	const options = [
		{ value: 'on' as const, label: 'Beer makes you sway' },
		{ value: 'off' as const, label: 'Steady picture' }
	];
	return choices('Beer', options, first, (v) => {
		tab.sways = v === 'on';
		try {
			kept?.setItem(KEY, v);
		} catch {
			// This browser keeps nothing: it holds for this visit.
		}
	});
}

/** Softens the picture by what has been drunk; a sober one costs nothing. */
export function softener(canvas: HTMLElement): (time: number) => void {
	let was = 0;
	return (time) => {
		const now = Math.round(((tab.blur(time) * canvas.clientHeight) / 1000) * 20) / 20;
		if (now === was) return;
		was = now;
		canvas.style.filter = now ? `blur(${now}px)` : '';
	};
}

/** The fair stands in autumn and is open from ten: whoever wants to go there gets both. */
export function opensFair(world: World, season: HTMLElement, hour: (v: number) => void): void {
	if (!isOpen(world.season))
		for (const b of season.querySelectorAll('button')) if (b.textContent === 'Autumn') b.click();
	if (runsAt(world.hour) && world.hour < 22.5) return;
	world.hour = 18.5;
	hour(world.hour);
}
