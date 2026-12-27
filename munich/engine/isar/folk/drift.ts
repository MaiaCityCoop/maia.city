// Whoever lets the river carry them: on a hot day people get in below the railway bridge and drift
// down the deep way, through the gaps in the boulders, to the Reichenbachbrücke. Some lie on their
// back, some swim with the chin on the water. Their way is a loop like all others; the way home is
// one stride long and deep under the river's bed, where nobody sees it.
import { someone } from '../../people/crowd';
import type { Loop, Ways } from '../../people/loops';
import { chance } from '../../people/random';
import { placeAt } from '../course';
import type { Site } from '../lawn/plan';
import { CHANNEL, rowAt } from '../shore/plan';
import { bathing, COLD, type Guest, LAWN } from './cast';
import { MOVE } from './poses';

/** Metres down the river where they get in and out: it is dark there, under a bridge. */
export const DRIFT = [262, 1790] as const;
const STEP = 0.8;
/** Metres under the water for the way home. */
const HOME = 40;
/** Pace in metres a second, which is the river's and a little of one's own; how deep the ground
 * they lie on in their pose is under the water; metres beside the deep way. */
const LINES = [
	{ name: 'drifts on the back', move: MOVE.back, pace: 1.24, deep: 0.2, aside: 0.6 },
	{ name: 'drifts and swims', move: MOVE.belly, pace: 1.42, deep: 0.4, aside: -0.7 }
] as const;
/** Metres of river there is for each of them when it is full. */
const APART = 62;

/** Both lines down the river, for the table the people's shader reads. */
export function drifts({ floor }: Site): Ways {
	const all: Ways = { at: [], loops: [] };
	for (const { name, pace, deep, aside } of LINES) {
		const start = all.at.length / 4;
		const line: [x: number, y: number, z: number][] = [];
		for (let s: number = DRIFT[0]; s <= DRIFT[1]; s += STEP) {
			const sway = 0.35 * Math.sin(s * 0.031 + aside);
			const [x, z] = placeAt(s, rowAt(CHANNEL, s) + aside + sway);
			if (floor.river(x, z)) line.push([x, floor.sheet!.here.level - deep, z]);
		}
		const [first, last] = [line[0]!, line.at(-1)!];
		line.push([last[0], last[1] - HOME, last[2]], [first[0], first[1] - HOME, first[2]]);
		const [xs, zs] = [line.map((p) => p[0]), line.map((p) => p[2])];
		line.forEach(([x, y, z], i) => {
			const [a, b] = [line[Math.max(i - 1, 0)]!, line[Math.min(i + 1, line.length - 3)]!];
			all.at.push(x, y, z, Math.atan2(b[0] - a[0], -(b[2] - a[2])));
		});
		all.loops.push({
			...{ start, count: line.length, step: STEP, pace, place: 'park', name, gates: [] },
			...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
			...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
		});
	}
	return all;
}
export const isDrift = (loop: Loop): boolean => LINES.some(({ name }) => name === loop.name);

/** The swimmers, in ones and twos. */
export function drifters(loops: readonly Loop[]): Guest[] {
	const out: Guest[] = [];
	loops.filter(isDrift).forEach((loop, l) => {
		const long = loop.count * loop.step;
		const many = Math.round(long / APART);
		const moves = LINES[l]!.move;
		for (let n = 0; n < many; n++) {
			const seed = 91000 + l * 1000 + n * 4;
			const start = ((n + 0.8 * chance(seed, 291)) / many) * long;
			const base = {
				loop,
				start,
				place: LAWN,
				rank: COLD + (0.98 - COLD) * chance(seed, 292)
			} as const;
			const two = chance(seed, 293) < 0.4;
			for (let k = 0; k < (two ? 2 : 1); k++) {
				const person = someone(seed + k, { ...base, start: start + k * 1.3, side: k * 1.15 });
				out.push({ person, moves, wears: (look) => bathing(look, seed + k) });
			}
		}
	});
	return out;
}
