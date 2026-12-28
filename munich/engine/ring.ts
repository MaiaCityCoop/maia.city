// Who moves is known for all of Munich, second by second, and drawn around whoever looks on: this
// says how far. In the whole city there is no such edge.
import type { Frame } from './part';
import { GROWN, type Small } from './small';

/** Metres over the ground up to which one looks around oneself, and from which on at a place far
 * ahead: from up there the ring lies around what one looks at. */
const [LOW, HIGH] = [60, 400];

export class Ring {
	/** Metres from its middle: as far as a small city has trees, too. */
	readonly reach: number;
	x = 0;
	z = 0;

	constructor(small?: Small) {
		this.reach = small ? GROWN[small.rung] : Number.POSITIVE_INFINITY;
	}

	/** Goes along with whoever looks on. */
	follow({ camera, look, above }: Pick<Frame, 'camera' | 'look' | 'above'>): void {
		const e = camera.matrixWorld.elements;
		[this.x, this.z] = [e[12]!, e[14]!];
		if (!(above > LOW)) return;
		const share = Math.min((above - LOW) / (HIGH - LOW), 1);
		this.x += (look.x - this.x) * share;
		this.z += (look.z - this.z) * share;
	}

	/** Metres from its middle. */
	from(x: number, z: number): number {
		return Math.sqrt((x - this.x) ** 2 + (z - this.z) ** 2);
	}

	out(x: number, z: number): boolean {
		return this.from(x, z) > this.reach;
	}
}
