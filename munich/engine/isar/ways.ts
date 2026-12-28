// The paths of the walk, from the map: their middle lines, how wide they are and what they are made
// of. The one that runs along the lawns of the right bank and the one under the trees of the left
// are what everybody walks, runs and rides on.
import type { Pt } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import { made } from '../render/queue';
import { ISLE, LONG, onCourse } from './course';

export type Way = { line: Pt[]; half: number; cycle: boolean; steps: boolean };
type Streets = { meta: unknown; arrays: Arrays };

const WALKED = new Set(['path', 'footway', 'cycleway', 'pedestrian', 'steps', 'track']);
/** Metres from the river's middle up to which its paths are the walk's own; beside the island they
 * go on to the far quay of the big arm. */
export const ours = (s: number, v: number): boolean =>
	s < ISLE ? v > -86 && v < 190 : v > -265 && v < 70;
/** Metres between two points of a line. */
const PIECE = 2.5;

export function fine(line: readonly Pt[], piece = PIECE): Pt[] {
	const out: Pt[] = [line[0]!];
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const n = Math.max(Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / piece), 1);
		for (let k = 1; k <= n; k++)
			out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
	}
	return out;
}

/** The map is read once: the trees ask for its paths before the walk is built. */
const read = new WeakMap<Arrays, Way[]>();

/** Every mapped path beside the southern river, cut off where it leaves the walk. */
export const waysOf = (streets: Streets): Way[] => made(reading(streets));

/** The same some streets at a time, for a picture that is running already. */
export function* reading(streets: Streets): Generator<void, Way[]> {
	const old = read.get(streets.arrays);
	if (old) return old;
	const ways = yield* readWays(streets);
	read.set(streets.arrays, ways);
	return ways;
}
/** Streets looked at in one go. */
const AT_ONCE = 1500;

function* readWays({ meta, arrays }: Streets): Generator<void, Way[]> {
	const { kinds } = meta as { kinds: string[] };
	const { info, points } = arrays as { info: Uint16Array; points: Int32Array };
	const out: Way[] = [];
	for (let i = 0, at = 0; i < info.length; i += 5) {
		if (i % (AT_ONCE * 5) === 0) yield;
		const [n, from] = [info[i + 4]!, at];
		at += n;
		const kind = kinds[info[i]!]!;
		if (!WALKED.has(kind)) continue;
		let here = false;
		for (let k = from; k < from + n && !here; k++)
			here = points[k * 2 + 1]! > 56000 && points[k * 2]! < 90000;
		if (!here) continue;
		const line = Array.from(
			{ length: n },
			(_, k): Pt => [points[(from + k) * 2]! / 100, points[(from + k) * 2 + 1]! / 100]
		);
		const half = Math.min(Math.max(info[i + 2]! / 20, 0.9), 2);
		let run: Pt[] = [];
		const close = () => {
			if (run.length > 1)
				out.push({ line: run, half, cycle: kind === 'cycleway', steps: kind === 'steps' });
			run = [];
		};
		for (const p of fine(line)) {
			const c = onCourse(...p);
			if (c && c[0] > 2 && c[0] < LONG - 2 && ours(...c)) run.push(p);
			else close();
		}
		close();
	}
	return out;
}

/** For any place: metres to the edge of the nearest path, negative on it. */
export class Near {
	private readonly cells = new Map<number, [x: number, z: number, half: number][]>();
	constructor(ways: readonly Way[]) {
		for (const { line, half } of ways)
			for (const [x, z] of fine(line, 1)) {
				const key = Math.floor(x / 8) * 10000 + Math.floor(z / 8);
				const list = this.cells.get(key);
				if (list) list.push([x, z, half]);
				else this.cells.set(key, [[x, z, half]]);
			}
	}
	/** Up to about eight metres; farther away it says 8. */
	off(x: number, z: number): number {
		let best = 8;
		const [i, j] = [Math.floor(x / 8), Math.floor(z / 8)];
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++)
				for (const [px, pz, half] of this.cells.get((i + a) * 10000 + j + b) ?? [])
					best = Math.min(best, Math.hypot(px - x, pz - z) - half);
		return best;
	}
}
