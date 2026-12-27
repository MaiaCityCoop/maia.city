// Somebody on foot sent against the things of the city: from four sides at each, straight at it and
// past it at a slant. And the ways to a place, felt out in small steps, for asking whether what
// stands there has shut one that was open.
import { isPost, type Named } from '../../engine/body';
import type { Space } from '../../engine/move/space';
import { GIRTH, standing, TALL, walk } from '../../engine/move/walk';
import { newWish } from '../../engine/move/wish';
import type { Near } from './town';

const DT = 1 / 30;
/** Seconds one walks at a thing, and metres to its edge at which one sets out. */
const [LASTS, OUT] = [2, 0.8];
const wish = newWish();

/** Whether a point lies in a body, seen from above. */
export function holds(b: Named, x: number, z: number): boolean {
	if (isPost(b)) return Math.hypot(x - b.x, z - b.z) < b.r;
	let odd = false;
	for (const ring of b.rings)
		for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
			const [[ax, az], [bx, bz]] = [ring[i]!, ring[j]!];
			if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) odd = !odd;
		}
	return odd;
}

export type Met = 'no room' | 'fine' | 'through' | 'stuck';

/** One walk at a thing from one side. `slant` radians past its middle; a slide has to come of it. */
export function meets(space: Space, { body, x, z, r }: Near, side: number, slant = 0): Met {
	const [dx, dz] = [Math.sin(side), -Math.cos(side)];
	const far = r + GIRTH + OUT;
	const [sx, sz] = [x - dx * far, z - dz * far];
	const low = isPost(body) ? body.y : Math.max(body.low, space.height(sx, sz) - 1);
	const y = space.floor(sx, Math.max(low, space.height(sx, sz)), sz);
	const [bottom, top] = isPost(body) ? [body.y, body.y + body.tall] : [body.low, body.high];
	// Too high to be met from this side, or no place to set out from.
	if (bottom > y + TALL || top < y + 0.45 || !space.free(sx, y, sz, GIRTH, TALL)) return 'no room';
	const w = standing(sx, y, sz, side + slant);
	wish.ahead = 1;
	for (let t = 0; t < LASTS; t += DT) {
		walk(w, wish, DT, space);
		if (Math.abs(w.y - y) < 0.5 && holds(body, w.x, w.z)) return 'through';
	}
	// Turned round one gets away again, wherever it has led.
	const [hx, hz] = [w.x, w.z];
	for (const turn of [Math.PI, Math.PI / 2, -Math.PI / 2, 0]) {
		const back = standing(hx, w.y, hz, side + slant + turn);
		for (let t = 0; t < 1.2; t += DT) {
			walk(back, wish, DT, space);
			if (Math.hypot(back.x - hx, back.z - hz) > 0.6) return 'fine';
		}
	}
	return 'stuck';
}

/** Metres between two places that are felt out, and how far one has to come to be away. */
const [GRID, AWAY] = [0.3, 9];
const REACH = Math.ceil(AWAY / GRID) + 3;
const SIDE = REACH * 2 + 1;

/** Whether one comes from the open to within `near` metres of a place, on foot and step by step. */
export function reached(space: Space, x: number, y: number, z: number, near = 0.9): boolean {
	const seen = new Uint8Array(SIDE * SIDE);
	const list: [number, number, number][] = [];
	const put = (i: number, j: number, from: number): void => {
		const k = (j + REACH) * SIDE + i + REACH;
		if (Math.abs(i) > REACH || Math.abs(j) > REACH || seen[k]) return;
		const [u, v] = [x + i * GRID, z + j * GRID];
		const floor = space.floor(u, from, v);
		if (Math.abs(floor - from) > 0.6 || !space.free(u, floor, v, GIRTH - 0.02, TALL)) return;
		seen[k] = 1;
		list.push([i, j, floor]);
	};
	const n = Math.ceil(near / GRID);
	for (let i = -n; i <= n; i++)
		for (let j = -n; j <= n; j++) if (Math.hypot(i, j) * GRID <= near) put(i, j, y);
	// From the place outwards: the way out is the way in. The farthest first is soon away.
	while (list.length) {
		const [i, j, from] = list.pop()!;
		if (Math.hypot(i, j) * GRID > AWAY) return true;
		const [a, b] = Math.abs(i) > Math.abs(j) ? [Math.sign(i) || 1, 0] : [0, Math.sign(j) || 1];
		put(i - a, j - b, from);
		put(i + b, j + a, from);
		put(i - b, j - a, from);
		put(i + a, j + b, from);
	}
	return false;
}
