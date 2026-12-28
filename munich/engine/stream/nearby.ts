// Bodies out of a list of the whole city, made for the places somebody asks about. Those around the
// eye are made ahead, as it goes. But questions come from elsewhere, too: where all the bicycles of
// the city may stand, where one gets off, what is around a game. They get a circle of their own, so
// that nothing far away is let into a tree because nobody was looking.
import type { Solids } from '../move/solids';

type Touched = Parameters<Solids['stands']>[5];
type Circle = { x: number; z: number; r: number; bodies: Solids };

/** Metres a body may reach into a circle from outside, and metres of a circle away from the eye. */
const EDGE = 4;
const ASIDE = 36;
/** Circles kept besides the one around the eye. */
const KEPT = 4;

const holds = (it: Circle, x: number, z: number, r: number): boolean =>
	Math.hypot(it.x - x, it.z - z) + r + EDGE < it.r;

export class Nearby implements Pick<Solids, 'stands' | 'holds'> {
	private eye?: Circle;
	/** The last one asked is the last one in the list. */
	private aside: Circle[] = [];

	/** `make` gives the bodies around a place, `round` metres are made around the eye, and again when
	 * it has gone `step` metres. */
	constructor(
		private readonly make: (x: number, z: number, r: number) => Solids,
		private readonly round: number,
		private readonly step: number
	) {}

	/** Other things stand there now. */
	again(): void {
		this.eye = undefined;
		this.aside = [];
	}

	/** The eye is here; whether its circle had to be made. */
	follow(x: number, z: number): boolean {
		const { eye, round, step } = this;
		if (eye && Math.hypot(eye.x - x, eye.z - z) < step) return false;
		this.eye = this.circle(x, z, round);
		return true;
	}

	stands(x: number, z: number, r: number, low: number, high: number, out: Touched): boolean {
		return this.at(x, z, r).stands(x, z, r, low, high, out);
	}

	holds(x: number, y: number, z: number, r: number, out: Touched): boolean {
		return this.at(x, z, r).holds(x, y, z, r, out);
	}

	private circle(x: number, z: number, r: number): Circle {
		return { x, z, r, bodies: this.make(x, z, r) };
	}

	private at(x: number, z: number, r: number): Solids {
		const { eye, aside } = this;
		if (eye && holds(eye, x, z, r)) return eye.bodies;
		let found = aside.findIndex((it) => holds(it, x, z, r));
		if (found < 0) {
			if (aside.length === KEPT) aside.shift();
			found = aside.push(this.circle(x, z, Math.max(ASIDE, (r + EDGE) * 2))) - 1;
		}
		const it = aside[found]!;
		aside.splice(found, 1);
		aside.push(it);
		return it.bodies;
	}
}
