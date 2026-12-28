// One line at a time for whoever has never been here: how to come down, how to walk, where to find
// something to ride, and how to steer it. Each is said until it has been done once.
import type { Traveller } from '../../engine/guest/travel';
import { placeOf } from '../../engine/guest/aboard';
import type { Phase } from '../../engine/play/surf/ride/surfing';
import { WALK } from '../../engine/zoom';
import { el } from '../dom';

export type Mode =
	| 'fall'
	| 'above'
	| 'walk'
	| 'find'
	| 'wheel'
	| 'boat'
	| 'wave'
	| 'swim'
	| 'drone'
	| 'bench'
	| 'along';

/** For keys and a mouse, and for fingers. */
export const TIPS: Record<Exclude<Mode, 'along'>, readonly [keys: string, fingers: string]> = {
	above: [
		'Scroll to come down into the street',
		'Drag to move, pinch to zoom, twist to turn. Tap twice to land'
	],
	walk: [
		'W A S D or the arrows walk, drag to look round',
		'Left thumb walks, the other looks round. Pinch to rise up'
	],
	find: [
		'Walk up to anything that moves, or ask below to be taken to it',
		'Walk up to anything that moves, or ask in the menu to be taken'
	],
	wheel: [
		'W and S are gas and brake, A and D steer',
		'The stick is gas and brake, the other thumb steers'
	],
	boat: [
		'Hold W to row, A and D turn. Rest beside a bank to get out',
		'The stick rows, the other thumb steers. Rest at a bank to get out'
	],
	wave: ['Lean with A and D, slowly', 'Lean with the stick, slowly'],
	swim: [
		'W A S D swim, Shift crawls. The river takes you along',
		'The stick swims, all the way out it crawls. The river takes you along'
	],
	bench: ['The arrows or W A S D get you up from the table', 'The stick gets you up again'],
	fall: ['The river takes you to the bank', 'The river takes you to the bank'],
	drone: ['W A S D fly, Space climbs, C sinks', 'The stick flies, the other thumb looks round']
};

/** The second thing fingers can do above, once they have moved the city about for a while. */
export const TIPPED = 'Slide two fingers up to see the horizon';
/** What runs on a line: between two stops nobody gets off. */
const LINED = new Set(['tram', 'bus', 'ubahn', 'sbahn']);

/** For whoever sits in something that runs on a line: when they can get off. */
export function ahead({ on, say }: Pick<Traveller, 'on' | 'say'>): string {
	if (!on || !LINED.has(on.ride.kind) || !say.stop || say.does === 'leave') return '';
	return `Next stop ${say.stop}, then you can get off`;
}

/** Metres or seconds after which one has got it. */
const LEARNT: Record<Exclude<Mode, 'along'>, number> = {
	...{
		above: Infinity,
		walk: 7,
		find: 9,
		wheel: 25,
		boat: 14,
		wave: 6,
		swim: 12,
		drone: 20,
		bench: 9,
		fall: Infinity
	}
};

/** Counted in seconds: nobody gets anywhere, or far too far. */
const TIMED = new Set<Mode>(['find', 'wave', 'bench']);
/** Fingers have got it after some seconds over the city; there the line is in their way. */
const HOVERED = 600;

/** From the fall off the board until one stands on the bank again. */
const FALLS = new Set<Phase>(['fall', 'under', 'swim', 'climb', 'out']);

/** What somebody is doing, as far as it needs another tip. */
export function modeOf({ m, on }: Traveller, walks: boolean, wave: Phase = 'none'): Mode {
	// Whoever has fallen in has other worries than how to lean.
	if (wave !== 'none') return FALLS.has(wave) ? 'fall' : 'wave';
	if (on?.ride.kind === 'bench') return 'bench';
	if (on) return placeOf(on)?.works ? 'boat' : 'along';
	if (m.way === 'wheel') return 'wheel';
	if (m.way === 'drone') return 'drone';
	if (m.view.zoom >= WALK) return 'above';
	return walks ? 'find' : 'walk';
}

export class Tips {
	readonly line = el('p', { className: 'munich-tip' });
	/** Whether anything drives yet: in the first picture nobody is sent to look for a ride. */
	rides = false;
	private readonly done = new Map<Mode, number>();
	private readonly last = { x: 0, z: 0 };
	private said = '';
	/** Something to say once, whatever one does, and for how many seconds. */
	private note = { text: '', left: 0 };

	/** Says something for some seconds before everything else. */
	tell(text: string, seconds = 6): void {
		this.note = { text, left: seconds };
	}

	constructor() {
		this.line.setAttribute('role', 'status');
	}

	/** Said once a frame; `touch` for fingers. A picture that has just opened waits a moment. */
	show(
		t: Traveller,
		dt: number,
		touch: boolean,
		water?: { on: boolean; tells: string },
		wave?: Phase
	): void {
		const { done, last } = this;
		const walks = this.rides && (done.get('walk') ?? 0) >= LEARNT.walk;
		const mode = water?.on ? 'swim' : modeOf(t, walks, wave);
		// The panel folds up for a swimmer: ui/munich.css asks for this.
		this.line.classList.toggle('swims', !!water?.on);
		const { x, z } = t.m.cam;
		const went = Math.min(Math.hypot(x - last.x, z - last.z), 1);
		Object.assign(last, { x, z });
		let text = '';
		if (mode === 'along') text = ahead(t);
		else {
			const so = done.get(mode) ?? 0;
			const enough = touch && mode === 'above' ? HOVERED : LEARNT[mode];
			if (so < enough) text = TIPS[mode][touch ? 1 : 0];
			if (text && touch && mode === 'above' && so > HOVERED / 2) text = TIPPED;
			done.set(mode, so + (TIMED.has(mode) ? dt : went));
		}
		// What a river says about itself goes before what the keys do.
		if (water?.tells) text = water.tells;
		if ((this.note.left -= dt) > 0) text = this.note.text;
		if (text === this.said) return;
		this.said = text;
		if (text) this.line.textContent = text;
		this.line.classList.toggle('there', !!text);
	}
}
