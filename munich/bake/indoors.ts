// Ways that the map draws through a house, without a word about a passage: arcades, malls, garages.
// Nobody can walk through a wall, so such a way ends where the house begins.
import type { Pt } from '../city/geo';
import { readOutlines, type Ring, within } from '../city/outlines';
import type { Arrays } from '../city/pack';
import { replaced } from '../engine/landmarks/replaced';
import { slice, type Street } from './streets';

const CELL = 32;
/** Metres between two looks, how far a way may run into a wall, and the least that is a way. */
const [STEP, TOUCH, LEAST] = [0.25, 2, 2];

/** Every house of the baked city that stands on the ground, its courtyards as further rings. */
function plans(arrays: Arrays): Ring[][] {
	const { info, rings, points } = arrays as unknown as Record<string, ArrayLike<number>>;
	const models = replaced(readOutlines(arrays));
	const list: Ring[][] = [];
	let point = 0;
	for (let at = 0; at < rings!.length; at += 2 + rings![at + 1]!) {
		const [house, count] = [rings![at]!, rings![at + 1]!];
		const plan = Array.from({ length: count }, (_, k): Ring => {
			const ring = Array.from({ length: rings![at + 2 + k]! }, (_, i): Pt => {
				const p = (point + i) * 2;
				return [points![p]! / 100, points![p + 1]! / 100];
			});
			point += ring.length;
			return ring;
		});
		if (info![house * 6 + 1]! < 2 && !models.has(house)) list.push(plan);
	}
	return list;
}

/** Answers whether a place lies inside a house. */
export function indoors(arrays: Arrays): (x: number, z: number) => boolean {
	const cells = new Map<string, Ring[][]>();
	for (const plan of plans(arrays)) {
		const [xs, zs] = [0, 1].map((k) => plan[0]!.map((p) => Math.floor(p[k]! / CELL)));
		for (let i = Math.min(...xs!); i <= Math.max(...xs!); i++)
			for (let j = Math.min(...zs!); j <= Math.max(...zs!); j++) {
				const cell = cells.get(`${i},${j}`);
				if (cell) cell.push(plan);
				else cells.set(`${i},${j}`, [plan]);
			}
	}
	return (x, z) =>
		(cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []).some(
			(plan) => plan.filter((ring) => within(ring, x, z)).length === 1
		);
}

/** The stretches of a line, in metres, that run inside for more than a touch. */
function inside(line: Pt[], long: number, at: (x: number, z: number) => boolean) {
	const found: [number, number][] = [];
	for (let d = 0; d <= long; d += STEP) {
		if (!at(...slice(line, d / long, d / long)[0]!)) continue;
		const last = found.at(-1);
		if (last && d - last[1] < 1) last[1] = d;
		else found.push([d, d]);
	}
	return found.filter(([a, b]) => b - a > TOUCH);
}

/** The streets without what runs through houses. Rails and roads for cars stay as they are. */
export function outdoors<T extends Pick<Street, 'line' | 'kind'>>(
	streets: readonly T[],
	at: (x: number, z: number) => boolean
): T[] {
	const cut = new Set(['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'service', 'track']);
	return streets.flatMap((street) => {
		if (!cut.has(street.kind)) return [street];
		const { line } = street;
		let long = 0;
		for (let i = 1; i < line.length; i++)
			long += Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]);
		const hidden = inside(line, long, at);
		if (!hidden.length) return [street];
		const ends = [0, ...hidden.flat(), long];
		return ends.flatMap((from, k) => {
			const to = ends[k + 1];
			if (k % 2 || to! - from < LEAST) return [];
			return [{ ...street, line: slice(line, from / long, to! / long) }];
		});
	});
}
