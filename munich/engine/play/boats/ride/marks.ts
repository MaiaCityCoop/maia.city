// What a ride leaves on the water: where a blade went in or came out, and where its drops fell.
// The ride writes it down, the picture draws a ring for each until it has run out.
import { chance } from '../../../people/random';
import { OUTBOARD, PRESS } from '../model/oar';
import type { Craft } from './physics';
import { onOar } from './strokes';

export const MARKS = 64;
/** Seconds between two drops that fall far enough apart to be seen as two. */
const DRIP = 0.085;

export class Marks {
	/** x, z, born, steep, crest to crest; the oldest is overwritten. */
	readonly list = new Float64Array(MARKS * 5).fill(-1e6);
	private next = 0;
	/** The last time each blade went in or came out: x, z, when, and whether it went in. */
	readonly blades = [0, 1].map(() => ({ x: 0, z: 0, born: -1e6, in: false }));
	private dripped = [0, 0];

	forget(): void {
		this.list.fill(-1e6);
		for (const b of this.blades) Object.assign(b, { born: -1e6, in: false });
		this.dripped.fill(0);
	}

	add(x: number, z: number, born: number, steep: number, wave: number): void {
		const i = this.next * 5;
		this.list[i] = x;
		this.list[i + 1] = z;
		this.list[i + 2] = born;
		this.list[i + 3] = steep;
		this.list[i + 4] = wave;
		this.next = (this.next + 1) % MARKS;
	}

	/** Looks at the oars after a step and notes what they did to the water. */
	note(c: Craft, time: number): void {
		if (c.kind !== 'row') return;
		const [sin, cos] = [Math.sin(c.yaw), Math.cos(c.yaw)];
		for (const side of [0, 1] as const) {
			const o = c.oars[side];
			const blade = this.blades[side]!;
			const under = o.dip > 0.5;
			const place = (out: number) => {
				const [left, , ahead] = onOar(o, side, out, own) as [number, number, number];
				at.x = c.x + sin * ahead - cos * left;
				at.z = c.z - cos * ahead - sin * left;
			};
			if (under !== blade.in) {
				place(PRESS);
				Object.assign(blade, at, { born: time, in: under });
				this.add(at.x, at.z, time, under ? 0.22 : 0.3, under ? 0.075 : 0.105);
			}
			if (o.dip > 0.05 || o.wet < 0.15 || time - this.dripped[side]! < DRIP) continue;
			this.dripped[side] = time;
			const luck = chance(Math.round(time * 120), side);
			if (luck > o.wet) continue;
			place(OUTBOARD - 0.4 * chance(Math.round(time * 120), side + 5));
			// It falls a third of a metre first.
			this.add(at.x, at.z, time + 0.25, 0.1 + 0.1 * luck, 0.028);
		}
	}
}
const at = { x: 0, z: 0 };
const own = [0, 0, 0];
