// What shines into a room: its windows and doors as areas of light, the suns, the lamps. Everything
// is worked out for a light of strength 1, so the city can later turn each up and down by itself.
import { GROUPS, type Room, type V3 } from '../../engine/rooms/contract';
import { SUNS, towards } from '../../engine/rooms/suns';
import type { Stand } from '../../engine/rooms/stand';
import { Vector3 } from 'three';
import { chance } from './dice';

export const SETS = ['sky', 'land', ...SUNS.map((_, i) => `sun${i}`), ...GROUPS];
export const FIRST_SUN = 2;
export const FIRST_LAMP = FIRST_SUN + SUNS.length;

const POINTS = 24;
export type Pane = {
	/** Middle of its foot, the way out, and the way along its width. */
	at: V3;
	out: V3;
	side: V3;
	w: number;
	h: number;
	head: 0 | 1 | 2;
	tint: V3;
	veil: number;
	area: number;
	/** Points spread over it, three numbers each. */
	points: Float32Array;
};

const HEAD = { flat: 0, round: 1, point: 2 } as const;

/** Metres from a point to the edge of an opening, positive inside: the shader's own rule. */
export function insideOf(x: number, y: number, w: number, h: number, head: 0 | 1 | 2): number {
	const side = w / 2 - Math.abs(x);
	if (!head) return Math.min(side, y, h - y);
	const spring = head === 1 ? h - w / 2 : h - w * 0.866;
	const arch =
		head === 1
			? w / 2 - Math.hypot(x, y - spring)
			: w - Math.hypot(Math.abs(x) + w / 2, y - spring);
	return Math.min(y > spring ? arch : side, y);
}

function pane(o: Room['doors'][number] | Room['windows'][number], id: number): Pane {
	const head = HEAD[o.head];
	const [ox, oz] = o.out;
	const points = new Float32Array(POINTS * 3);
	let tries = 0;
	let kept = 0;
	while (kept < POINTS && tries < 4000) {
		// Two irrational steps spread the points evenly over the opening.
		const u = (0.5 + tries * 0.7548776662 + chance(id, 3)) % 1;
		const v = (0.5 + tries * 0.5698402909 + chance(id, 5)) % 1;
		tries++;
		const [x, y] = [(u - 0.5) * o.w, v * o.h];
		if (insideOf(x, y, o.w, o.h, head) < 0.01) continue;
		points.set([o.at[0] + oz * x, o.at[1] + y, o.at[2] - ox * x], kept++ * 3);
	}
	const share = kept / Math.max(tries, 1);
	const glazed = 'tint' in o;
	return {
		at: o.at,
		out: [ox, 0, oz],
		side: [oz, 0, -ox],
		w: o.w,
		h: o.h,
		head,
		tint: glazed ? o.tint : [1, 1, 1],
		veil: glazed ? (o.veil ?? 0.1) : 0,
		area: o.w * o.h * share,
		points
	};
}

export type Lights = {
	panes: Pane[];
	/** The suns as seen in the room's own frame. */
	suns: V3[];
	lamps: Room['lamps'];
};

export function lightsOf(room: Room, stand: Stand): Lights {
	return {
		panes: [...room.windows, ...room.doors].map(pane),
		suns: SUNS.map((s) => new Vector3(...towards(s)).transformDirection(stand.toRoom).toArray()),
		lamps: room.lamps
	};
}

const smooth = (a: number, b: number, v: number) => {
	const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
	return t * t * (3 - 2 * t);
};
/** Shares of sky and of land one sees outside in a direction: outside() in lit.glsl.ts. */
export function outside(y: number, out: Float64Array): void {
	const up = smooth(0, 0.22, y);
	out[0] = up * (1 - 0.25 * Math.max(y, 0));
	out[1] = (1 - up) * (1 + 0.5 * smooth(-0.25, 0, y));
}
