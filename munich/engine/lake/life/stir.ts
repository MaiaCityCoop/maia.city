// Who disturbs whom on the water. Boats and walkers are gathered here for the birds to keep clear
// of; the nearest swimming birds take wakes in return, so the lake shows where they went.
import type { Frame } from '../../part';
import { everyWake, takeWake, type Wake } from '../shore/wakes';
import type { Bird } from './flocks';
import { COMERS, type Comer, newComers } from './ways/shy';
import type { Here } from './ways/track';

/** Wakes birds take at once. The water draws twelve, and boats need theirs. */
const OURS = 6;
/** A wake this wide is a boat's, and so many may be out: the hire's, the guests' and one's own. */
const [BOAT, BOATS] = [0.6, 40];

export class Stir {
	readonly comers: Comer[] = newComers(BOATS + COMERS);
	/** Others may put themselves here: whoever walks, rows or runs at the lake. */
	readonly guests: Comer[] = newComers();
	/** The nearest people of the shore. */
	readonly folk: Comer[] = newComers();
	private readonly wakes: Wake[] = Array.from({ length: OURS }, () => takeWake(0.18));
	private readonly far = new Float32Array(OURS);

	/** All boats by their wakes, for a bird far from the viewer gives way too; guests by what they
	 * wrote, and the viewer on foot. */
	gather({ camera, above, dt }: Frame): void {
		let n = 0;
		const add = (x: number, z: number, reach: number, speed: number) => {
			if (n >= this.comers.length || reach <= 0) return;
			const c = this.comers[n++]!;
			c.x = x;
			c.z = z;
			c.reach = reach;
			c.speed = speed;
		};
		everyWake(({ x, z, wide, speed }) => {
			if (wide > BOAT) add(x, z, 1.6 + wide, speed);
		});
		for (const g of this.guests) add(g.x, g.z, g.reach, g.speed);
		for (const g of this.folk) add(g.x, g.z, g.reach, g.speed);
		// Whoever looks from eye level stands there; a film's camera that only visits does not.
		if (above < 2.6 && dt > 0) add(camera.position.x, camera.position.z, 2.1, 0.6);
		for (; n < this.comers.length; n++) this.comers[n]!.reach = 0;
		this.far.fill(Infinity);
		for (const w of this.wakes) w.off = true;
	}

	/** Hears of every bird on the water near the viewer and keeps the nearest that move. */
	readonly swims = (
		x: number,
		z: number,
		here: Here,
		turn: number,
		far: number,
		bird: Bird
	): void => {
		if (here.speed < 0.04) return;
		// From the shore a wake is seen long before the bird is. One raft that mills about close by
		// must not take them all: whoever leads a flock comes first, and whoever is quick.
		far *= (bird.leads ? 0.3 : 1) * (here.speed > 0.2 ? 1 : 1.8);
		let at = 0;
		for (let i = 1; i < OURS; i++) if (this.far[i]! > this.far[at]!) at = i;
		if (far >= this.far[at]!) return;
		this.far[at] = far;
		const w = this.wakes[at]!;
		w.x = x;
		w.z = z;
		w.turn = turn;
		w.speed = here.speed;
		w.wide = 0.16 * bird.size + (bird.kind === 4 ? 0.2 : 0);
		w.off = false;
	};

	/** The wakes in use, for tests and for whoever wants to look. */
	readonly shown = (): readonly Wake[] => this.wakes.filter((w) => !w.off);

	dispose(): void {
		for (const w of this.wakes) w.off = true;
	}
}
