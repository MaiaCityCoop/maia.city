// Who moves is known for all of Munich, second by second, and drawn around whoever looks on: this
// says how far. In the whole city there is no such edge.
import type { Frame } from './part';
import { GROWN, type Small } from './small';

/** Metres over the ground up to which one looks around oneself, and from which on at a place far
 * ahead: from up there the ring lies around what one looks at. */
const [LOW, HIGH] = [60, 400];
/** Whoever looks at the horizon looks at no place: then its middle is so many times its reach away. */
const AHEAD = 1.5;

export class Ring {
	/** Metres from its middle: as far as a small city has trees, too. */
	readonly reach: number;
	x = 0;
	z = 0;

	constructor(small?: Small) {
		this.reach = small ? GROWN[small.rung] : Number.POSITIVE_INFINITY;
	}

	/** Goes along with whoever looks on. What they look at is where their look meets the ground: the
	 * `look` of a frame lies a few steps before the eye, however high it hovers. */
	follow({ camera, above }: Pick<Frame, 'camera' | 'above'>): void {
		const e = camera.matrixWorld.elements;
		[this.x, this.z] = [e[12]!, e[14]!];
		if (!(above > LOW) || !Number.isFinite(this.reach)) return;
		const share = Math.min((above - LOW) / (HIGH - LOW), 1);
		// The third column points backwards: ahead is the other way.
		const [back, down, side] = [e[10]!, e[9]!, e[8]!];
		const flat = Math.hypot(side, back) || 1;
		const most = this.reach * AHEAD;
		const far = down > 0 ? Math.min((above * flat) / down, most) : most;
		this.x -= (side / flat) * far * share;
		this.z -= (back / flat) * far * share;
	}

	/** Metres from its middle. */
	from(x: number, z: number): number {
		return Math.sqrt((x - this.x) ** 2 + (z - this.z) ** 2);
	}

	out(x: number, z: number): boolean {
		return this.from(x, z) > this.reach;
	}
}
