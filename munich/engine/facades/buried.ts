// Some houses of the map stand inside one another: a tower and the block it belongs to, a hall and
// its glass front. A wall that lies within another house is never seen, and must not push its
// mouldings out through the wall before it.
import { outward } from './bodies';
import type { House, Stretch } from './houses';

/** Metres before a wall where the next house may not already begin. */
const BEFORE = 0.22;

const inside = ({ rings }: House, x: number, z: number): boolean => {
	let odd = false;
	for (const ring of rings)
		for (const { ax, az, bx, bz } of ring)
			if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd;
	return odd;
};

/** Whether another house of `all` stands right before the middle of a stretch and is as high. */
export function buried(h: House, s: Stretch, all: readonly House[]): boolean {
	if (s.length < 0.3) return true;
	const n = outward(s);
	const [x, z] = [(s.ax + s.bx) / 2 + n[0] * BEFORE, (s.az + s.bz) / 2 + n[2] * BEFORE];
	return all.some((o) => o !== h && o.base + o.eaves > h.base + h.eaves - 3 && inside(o, x, z));
}
