// What the water says to whoever is in it or beside it: one short line at a time, each in good time
// and never twice in a row. The words are in words.ts; here is when they are said.
import type { Season } from '../../../film/types';
import type { Ladder } from './ladders';
import { swing } from '../../move/wish';
import type { Edge } from './moves';
import { besideRope, type Rope } from './weirs';
import { SAYS, truth, type Which } from './words';

/** Seconds a sentence stays on the screen, and until the same one may come again. */
export const READS = 6.5;
const AGAIN = 25;
/** Seconds one swims in vain before somebody says why. */
const VAIN = 2.5;
/** Metres above a rope within which it is spoken of: to a swimmer, and to somebody who wades. */
const HEARD = { swims: 75, wades: 34 } as const;

export type Body = { x: number; z: number; vx: number; vz: number };

export class Voice {
	/** What is said now. */
	line = '';
	private since = -99;
	private readonly told = new Set<Which>();
	private readonly lately = new Map<string, number>();
	private vain = 0;

	/** Lets a sentence end once it has been read. */
	step(time: number): void {
		if (time - this.since > READS || time < this.since) this.line = '';
	}

	tell(text: string, time: number): void {
		this.line = text;
		this.since = time;
	}

	/** Says something that is still true later, but not again and again. */
	private hints(text: string, time: number, key = text): void {
		if (this.line || time - (this.lately.get(key) ?? -AGAIN) < AGAIN) return;
		this.lately.set(key, time);
		this.tell(text, time);
	}

	/** Each water tells about itself once. */
	says(which: Which, z: number, time: number, season: Season): void {
		if (this.told.has(which) || this.line) return;
		this.told.add(which);
		this.tell(truth(which, z, season), time);
	}

	/** A rope with buoys lies ahead: said in time, and again by the hand that holds it. */
	warns(ropes: readonly Rope[], b: Body, time: number, swims: boolean, holds = false): void {
		const far = swims ? HEARD.swims : HEARD.wades;
		for (const rope of ropes) {
			const [along, above] = besideRope(rope, b.x, b.z);
			if (above < -1 || above > far || along < -25 || along > rope.long + 25) continue;
			const comes = -(b.vx * rope.up[0] + b.vz * rope.up[1]);
			if (swims && !holds && above / Math.max(comes, 0.15) > 45) continue;
			if (!swims) this.hints(SAYS.shallow, time);
			else this.tell(holds ? SAYS.rope : SAYS.near, time - READS + 1);
			return;
		}
	}

	/** Who swims against more than they can do hears what helps. */
	against(ahead: number, yaw: number, b: Body, run: number, dt: number, time: number): void {
		const gains = b.vx * Math.sin(yaw) - b.vz * Math.cos(yaw);
		const lost = ahead > 0.4 && run > 0.6 && gains < 0.12;
		this.vain = lost ? this.vain + dt : Math.max(this.vain - dt * 2, 0);
		if (this.vain < VAIN) return;
		this.hints(SAYS.strong, time);
	}

	/** On top of a wall: why the key does nothing, and where one gets down instead. */
	beside(edge: Edge, yaw: number, at: { x: number; z: number }, l: Ladder | null, time: number) {
		if (edge.weir) {
			this.hints(SAYS.weir, time, 'edge');
			return;
		}
		const why = edge.high ? SAYS.high : SAYS.thin;
		if (!l) {
			this.hints(`${why}. ${SAYS.along}`, time, 'edge');
			return;
		}
		const [dx, dz] = [l.x - at.x, l.z - at.z];
		const far = Math.max(Math.round(Math.hypot(dx, dz)), 2);
		this.hints(`${why}. A ladder leads down ${far} m ${sideOf(yaw, dx, dz)}`, time, 'edge');
	}
}

/** Where something lies for somebody who looks along `yaw`. */
export function sideOf(yaw: number, dx: number, dz: number): string {
	const off = swing(yaw, Math.atan2(dx, -dz));
	if (Math.abs(off) < 0.6) return 'ahead';
	if (Math.abs(off) > 2.5) return 'behind you';
	return off > 0 ? 'to your right' : 'to your left';
}
