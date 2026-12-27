// Does every house have a whole roof that faces up and ends at its walls?
import { within } from '../../city/outlines';
import type { Fault } from './faults';
import { type Drawn, drawn, holds, toWall } from './plan';
import { baked, numbers } from './town';

type Spot = readonly [number, number, number];
const cross = (a: Spot, b: Spot, c: Spot): Spot => {
	const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
	const [wx, wy, wz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
	return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
};

/** A roof's triangles, in metres, its heights over the eaves. */
export function* planes(h: Drawn): Generator<[Spot, Spot, Spot]> {
	const { roofIndex, roofXZ, roofY } = numbers(baked().buildings.arrays);
	const spot = (t: number): Spot => {
		const v = h.at.point + roofIndex![t]!;
		return [roofXZ![v * 2]! / 100, roofY![v]! / 100, roofXZ![v * 2 + 1]! / 100];
	};
	for (let t = h.at.from; t < h.at.to; t += 3) yield [spot(t), spot(t + 1), spot(t + 2)];
}

/** From this share of its size on a plane that faces down is more than an upright one that leans. */
const UPRIGHT = 0.02;
/** Square metres on the plan of a plane that faces down. A gable stands upright; that its top was
 * stored a centimetre beside its foot does not turn it inside out, however long it is. */
export function turnedOver(t: readonly [Spot, Spot, Spot]): number {
	const n = cross(...t);
	return n[1] < -0.02 && -n[1] > UPRIGHT * Math.hypot(...n) ? -n[1] / 2 : 0;
}

export type Roofs = { bare: Fault[]; down: Fault[]; far: Fault[]; slivers: Fault[] };

/** Metres a point lies outside a house. */
function outside(h: Drawn, x: number, z: number): number {
	if (holds(h, x, z)) return 0;
	let best = Infinity;
	for (const s of h.rings.flat()) {
		const l = s.length * s.length;
		const t = ((x - s.ax) * (s.bx - s.ax) + (z - s.az) * (s.bz - s.az)) / l;
		const k = Math.min(Math.max(t, 0), 1);
		best = Math.min(best, Math.hypot(s.ax + (s.bx - s.ax) * k - x, s.az + (s.bz - s.az) * k - z));
	}
	return best;
}

function look(h: Drawn, out: Roofs): void {
	const [x, z] = h.box;
	const what = `house ${h.i}, ${h.cover}`;
	let [down, far, slivers] = [0, 0, 0];
	const up: (readonly [Spot, Spot, Spot])[] = [];
	for (const t of planes(h)) {
		const n = cross(...t);
		const long = Math.max(
			...t.map((p, i) => Math.hypot(...p.map((v, k) => v - t[(i + 1) % 3]![k]!)))
		);
		if (Math.hypot(...n) < 0.002 * long) slivers = Math.max(slivers, long);
		else if (n[1] < 0) down += turnedOver(t);
		else if (n[1] > 0.02) up.push(t);
		for (const [px, , pz] of t)
			if (
				px < h.box[0] - 1 ||
				px > h.box[2] + 1 ||
				pz < h.box[1] - 1 ||
				pz > h.box[3] + 1 ||
				h.cover !== 'deck'
			)
				far = Math.max(far, outside(h, px, pz));
	}
	if (slivers > 1) out.slivers.push({ x, z, much: slivers, what });
	if (down > 0.5) out.down.push({ x, z, much: down, what: `m2 of ${what}` });
	if (far > 1.5) out.far.push({ x, z, much: far, what });
	const open = uncovered(h, up);
	if (open.size > 1)
		out.bare.push({ x: open.x, z: open.z, much: open.size, what: `m2 of ${what}` });
}

/** Square metres of a house that no plane of its roof covers, asked at a net of points. */
function uncovered(h: Drawn, up: (readonly [Spot, Spot, Spot])[]) {
	const [x0, z0, x1, z1] = h.box;
	const step = Math.max(Math.sqrt(((x1 - x0) * (z1 - z0)) / 150), 0.5);
	const flat = up.map((t) => t.map(([px, , pz]): [number, number] => [px, pz]));
	const spot = { x: x0, z: z0, size: 0 };
	for (let x = x0 + step / 2; x < x1; x += step)
		for (let z = z0 + step / 2; z < z1; z += step) {
			if (!holds(h, x, z) || flat.some((t) => within(t, x, z))) continue;
			// A point right on the seam of two planes belongs to neither.
			if (flat.some((t) => within(t, x + 0.03, z + 0.02))) continue;
			// Roofs are laid over a simpler outline: a hand's width at the wall lies under the eaves.
			if (h.plan.some((ring) => toWall({ ring }, x, z) < 0.35)) continue;
			Object.assign(spot, { x, z, size: spot.size + step * step });
		}
	return spot;
}

export function roofs(): Roofs {
	const out: Roofs = { bare: [], down: [], far: [], slivers: [] };
	for (const h of drawn()) look(h, out);
	return out;
}
