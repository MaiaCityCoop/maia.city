// One oar in the water. The hands pull with a force people have, the blade finds its hold in the
// lake, and the stroke takes as long as the boat lets it: slow from standstill, quick at pace.
import { clamp, share } from '../../../move/wish';
import { PRESS } from '../model/oar';

export type Stroke = 'rest' | 'back' | 'ready' | 'drop' | 'drive' | 'lift' | 'hold';
export type Oar = {
	/** Radians the blade stands towards the bow (+) or the stern (-) of straight out. */
	sweep: number;
	/** 0 over the water, 1 under it. */
	dip: number;
	/** 0 upright as it pulls, 1 flat as it flies back. */
	flat: number;
	stroke: Stroke;
	/** -1 pushes, 1 pulls. */
	way: number;
	/** Newtons the water gives, ahead positive: for boat, rings and splash. */
	force: number;
	/** 1 as the blade comes out of the water, then it drips dry. */
	wet: number;
};
export const newOar = (): Oar => ({
	...{ sweep: 0.1, dip: 0, flat: 1, stroke: 'rest', way: 0, force: 0, wet: 0 }
});

/** How far the blade reaches towards the bow at the catch, and to the stern at the finish. */
const CATCH = 0.74;
const FINISH = -0.62;
/** Half of water's density times the drag of a flat blade of 0.075 m². */
const BLADE = 50;
/** What a hand on holiday pulls, at the blade. */
const PULL = 64;
const FLY = 1.75;

/** Whether it waits for the other oar, so that two hands pull together. */
const waits = (own: Oar, other: Oar): boolean =>
	other.way === own.way &&
	(other.stroke === 'back' || other.stroke === 'lift' || other.stroke === 'drive');

/** One step. `past` is how fast the lake runs by at the blade, metres a second towards the stern. */
export function stroke(o: Oar, other: Oar, want: number, hold: boolean, past: number, dt: number) {
	const way = Math.abs(want) < 0.15 ? 0 : Math.sign(want);
	const reach = Math.cos(o.sweep) * PRESS;
	o.force = 0;
	o.wet = Math.max(o.wet - dt * 0.14, 0);
	if (hold) o.stroke = 'hold';
	else if (o.stroke === 'hold') o.stroke = 'lift';
	const settle = (dip: number, flat: number, quick: number) => {
		o.dip += clamp(dip - o.dip, -dt * quick, dt * quick);
		o.flat += (flat - o.flat) * share(dt, 0.07);
	};
	switch (o.stroke) {
		case 'rest':
			settle(0, 1, 5);
			o.sweep += (0.12 - o.sweep) * share(dt, 0.6);
			if (way) o.stroke = 'back';
			break;
		case 'back': {
			// The blade flies back flat over the water to where the next stroke begins.
			if (!way) o.stroke = 'rest';
			o.way = way || o.way;
			settle(0, 1, 6);
			const goal = o.way > 0 ? CATCH : FINISH;
			const left = goal - o.sweep;
			o.sweep += clamp(left, -dt * FLY, dt * FLY) * clamp(Math.abs(left) * 4 + 0.25, 0, 1);
			if (Math.abs(left) < 0.03) o.stroke = 'ready';
			break;
		}
		case 'ready':
			settle(0, 0, 6);
			if (!way) o.stroke = 'rest';
			else if (way !== o.way) o.stroke = 'back';
			else if (!waits(o, other)) o.stroke = 'drop';
			break;
		case 'drop':
			settle(1, 0, 7);
			if (o.dip >= 1) o.stroke = 'drive';
			break;
		case 'drive': {
			settle(1, 0, 7);
			// The speed through the water at which the blade holds as much as the hand gives.
			const slip = Math.sqrt((PULL * clamp(Math.abs(want), 0.3, 1)) / BLADE) * o.way;
			const turn = clamp((slip + past) / reach, -2.6, 2.6);
			// It never moves against the hand: a boat that runs faster carries it along.
			const rate = o.way > 0 ? Math.max(turn, 0.3) : Math.min(turn, -0.3);
			o.sweep -= rate * dt;
			push(o, rate * reach - past);
			if (!way || (o.way > 0 ? o.sweep < FINISH : o.sweep > CATCH)) o.stroke = 'lift';
			break;
		}
		case 'lift':
			settle(0, 0.6, 6);
			o.wet = 1;
			if (o.dip <= 0) o.stroke = way ? 'back' : 'rest';
			break;
		case 'hold':
			settle(1, 0, 5);
			o.sweep += (0 - o.sweep) * share(dt, 0.3);
			push(o, -past);
			o.wet = 1;
	}
}

/** What the lake answers a blade that moves through it: `through` is positive towards the stern. */
function push(o: Oar, through: number): void {
	o.force = BLADE * o.dip * through * Math.abs(through) * Math.cos(o.sweep);
}
