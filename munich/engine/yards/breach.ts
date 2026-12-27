// A way broken through a house, wall by wall. An outline that is cut stays one line and runs over
// places where no wall is; whoever pushes a walker away from walls needs the walls alone.
import type { Pt } from '../../city/geo';
import type { Ring } from '../../city/outlines';
import { onWay, placeIn, type WayIn } from './plan';

/** Metres that a wall may reach into a way and still count as standing beside it. */
const GRAZE = 0.3;

/** Walls one after the other: x, z of both their ends. */
export type Edges = number[];

export const edgesOf = (rings: readonly Ring[]): Edges =>
	rings.flatMap((ring) => ring.flatMap((a, i) => [...a, ...ring[(i + 1) % ring.length]!]));

/** The share of a wall, from and to, that lies within 0..long and -half..half; null for none. */
function clip(a: Pt, b: Pt, from: number, to: number, half: number): [number, number] | null {
	let [k0, k1] = [0, 1];
	for (const [p, q, low, high] of [
		[a[0], b[0], from, to],
		[a[1], b[1], -half, half]
	] as const) {
		const d = q - p;
		if (Math.abs(d) < 1e-9) {
			if (p < low || p > high) return null;
			continue;
		}
		const [u, v] = [(low - p) / d, (high - p) / d];
		k0 = Math.max(k0, Math.min(u, v));
		k1 = Math.min(k1, Math.max(u, v));
	}
	return k1 - k0 > 1e-6 ? [k0, k1] : null;
}

/** The parts of the line from p to q that run through a house, given in the way's own frame. */
function through(p: Pt, q: Pt, house: Edges): [number, number][] {
	const [dx, dz] = [q[0] - p[0], q[1] - p[1]];
	const at: number[] = [];
	let inside = false;
	for (let i = 0; i < house.length; i += 4) {
		const [ax, az, bx, bz] = [house[i]!, house[i + 1]!, house[i + 2]!, house[i + 3]!];
		if (az > p[1] !== bz > p[1] && p[0] < ((bx - ax) * (p[1] - az)) / (bz - az) + ax)
			inside = !inside;
		const [sa, sb] = [
			(ax - p[0]) * dz - (az - p[1]) * dx > 0,
			(bx - p[0]) * dz - (bz - p[1]) * dx > 0
		];
		if (sa === sb) continue;
		const [ex, ez] = [bx - ax, bz - az];
		const k = ((ax - p[0]) * ez - (az - p[1]) * ex) / (dx * ez - dz * ex);
		if (k > 0 && k < 1) at.push(k);
	}
	const cuts = [0, ...at.sort((a, b) => a - b), 1];
	return cuts.slice(1).flatMap((to, i): [number, number][] => {
		const run = (i % 2 === 0) === inside && to - cuts[i]! > 1e-6;
		return run ? [[cuts[i]!, to]] : [];
	});
}

/** A house's walls with a way broken through them, and those of the part that hangs over it. */
export function breach(house: Edges, way: WayIn, over: number): { left: Edges; hung: Edges } {
	const [from, to, half] = [-over, way.length + over, way.wide / 2];
	const [left, hung]: Edges[] = [[], []];
	const own: Edges = [];
	const put = (list: Edges, a: Pt, b: Pt, k: number, l: number) => {
		const at = (s: number) => placeIn(way, a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s);
		if (l - k > 1e-6) list.push(...at(k), ...at(l));
	};
	// A wall that only grazes the way ends a slit or a niche next to it: it moves to the way's side.
	const beside = (a: Pt, b: Pt, [k, l]: [number, number]) => {
		const at = (s: number): Pt => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
		const [p, q] = [at(k), at(l)];
		const side = Math.sign(p[1] + q[1]) * half;
		if (Math.max(Math.abs(p[1] - side), Math.abs(q[1] - side)) > GRAZE) return;
		// There and back: who counts walls to know what lies in the house must not count one more.
		for (const list of [left!, hung!])
			for (const [from, to] of [[p[0], q[0]] as const, [q[0], p[0]] as const])
				put(list, [from, side], [to, side], 0, 1);
	};
	for (let i = 0; i < house.length; i += 4) {
		const a = onWay(way, house[i]!, house[i + 1]!);
		const b = onWay(way, house[i + 2]!, house[i + 3]!);
		own.push(...a, ...b);
		const inside = clip(a, b, from, to, half);
		if (!inside) {
			left!.push(house[i]!, house[i + 1]!, house[i + 2]!, house[i + 3]!);
			continue;
		}
		put(left!, a, b, 0, inside[0]);
		put(left!, a, b, inside[1], 1);
		put(hung!, a, b, ...inside);
		beside(a, b, inside);
	}
	const corners: Pt[] = [
		[from, -half],
		[to, -half],
		[to, half],
		[from, half]
	];
	corners.forEach((p, i) => {
		const q = corners[(i + 1) % 4]!;
		for (const [k, l] of through(p, q, own)) {
			put(left!, p, q, k, l);
			put(hung!, p, q, k, l);
		}
	});
	return { left: left!, hung: hung! };
}
