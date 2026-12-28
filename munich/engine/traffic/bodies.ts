// A fixed number of bodies for many places: whoever comes near the eye gets one that somebody left
// behind has given back. The nearest come first, a few in every picture, so that a jump across the
// city is no longer picture than a step.

/** Metres the middle of the ring moves before it is asked anew who is in it. */
const STEP = 25;
/** Metres beyond the ring in which a body stays with its place, so that none goes to and fro. */
const LATER = 60;
/** Metres that count as equally near when many wait. */
const APART = 25;

/** What stands somewhere, and may be moved by somebody. */
export type Spot = { readonly x: number; readonly z: number };
type Middle = { x: number; z: number; from(x: number, z: number): number };

export class Bodies {
	/** The body each place has, or -1. */
	readonly ids: number[];
	/** Places that are in the ring and have no body, though all have been given out: none, if there
	 * are as many as the ring can ever hold; a gate looks at it. */
	lost = 0;
	private readonly free: number[];
	/** Who has a body, in no order. */
	readonly here: number[] = [];
	private waiting: number[] = [];
	private at = { x: Number.POSITIVE_INFINITY, z: 0 };

	constructor(
		private readonly places: Spot[],
		bodies: readonly number[],
		private readonly reach: number,
		private readonly give: (place: number, body: number) => void,
		private readonly take: (body: number) => void
	) {
		this.ids = places.map(() => -1);
		this.free = [...bodies].reverse();
	}

	/** One more place, found only when somebody came by. */
	add(place: Spot): void {
		this.places.push(place);
		this.ids.push(-1);
		this.at.x = Number.POSITIVE_INFINITY;
	}

	/** One picture: at most so many get their bodies. */
	update(ring: Middle, most: number): void {
		if (ring.from(this.at.x, this.at.z) > STEP) this.choose(ring);
		for (let n = 0; n < most && this.waiting.length; n++) {
			const place = this.waiting.pop()!;
			const body = this.free.pop();
			if (body === undefined) {
				this.lost = this.waiting.length + 1;
				this.waiting.length = 0;
				return;
			}
			this.ids[place] = body;
			this.here.push(place);
			this.give(place, body);
		}
	}

	private choose(ring: Middle): void {
		const { places, ids, here, free, reach } = this;
		this.at = { x: ring.x, z: ring.z };
		this.lost = 0;
		let left = 0;
		for (const i of here) {
			if (ring.from(places[i]!.x, places[i]!.z) <= reach + LATER) {
				here[left++] = i;
				continue;
			}
			this.take(ids[i]!);
			free.push(ids[i]!);
			ids[i] = -1;
		}
		here.length = left;
		const rows: number[][] = [];
		for (let i = 0; i < places.length; i++) {
			if (ids[i] !== -1) continue;
			const far = ring.from(places[i]!.x, places[i]!.z);
			// One step more, for by the next look one may be that much nearer.
			if (far <= reach + STEP) (rows[Math.floor(far / APART)] ??= []).push(i);
		}
		// The last of the list comes first.
		this.waiting = rows.reverse().flat();
	}
}
