// The trees of the yards, which the bake has set and nobody planted yet: a chestnut or a lime that
// fills a large yard, a maple, a birch or a cherry where there is less room. The plants' own part
// draws them (engine/plants/index.ts); here is only which tree stands where, and how tall.
import type { HeightAt } from '../../../city/height';
import type { Arrays as Packed } from '../../../city/pack';
import { chance, HABIT, SPECIES, type Species } from '../../plants/species';
import type { Standing } from '../../plants/stand';
import { type Yard, yardsIn } from '../plan';

type Arrays = Record<string, ArrayLike<number>>;
/** Metres between trees that all may keep their full crown. */
const CLOSE = 5;
/** Side of the squares yards are looked up by. */
const WIDE = 64;

export type Stem = { x: number; z: number };
/** Where the bake has set them. */
export function stemsIn(arrays: Arrays): Stem[] {
	const list = arrays.yardTrees ?? [];
	return Array.from({ length: list.length >> 1 }, (_, i) => ({
		x: list[i * 2]! / 100,
		z: list[i * 2 + 1]! / 100
	}));
}

/** What grows in a yard with so much room round its middle. */
function kindFor(room: number, luck: number): Species {
	if (room > 9) return luck < 0.45 ? 'chestnut' : luck < 0.8 ? 'lime' : 'maple';
	if (room > 5)
		return luck < 0.3 ? 'maple' : luck < 0.55 ? 'lime' : luck < 0.8 ? 'birch' : 'cherry';
	return luck < 0.5 ? 'cherry' : 'birch';
}

/** Which yard a tree stands in; yards are kept by squares, for there are nine thousand trees. */
function nearestIn(yards: readonly Yard[]): (s: Stem) => Yard | undefined {
	const squares = new Map<number, Yard[]>();
	const key = (i: number, j: number) => i * 65536 + j;
	for (const y of yards) {
		const k = key(Math.floor(y.at[0] / WIDE), Math.floor(y.at[1] / WIDE));
		squares.set(k, [...(squares.get(k) ?? []), y]);
	}
	return ({ x, z }) => {
		let [best, least]: [Yard | undefined, number] = [undefined, Infinity];
		const [i, j] = [Math.floor(x / WIDE), Math.floor(z / WIDE)];
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++)
				for (const y of squares.get(key(i + a, j + b)) ?? []) {
					const off = Math.hypot(y.at[0] - x, y.at[1] - z) - Math.sqrt(y.area / Math.PI);
					if (off < least) [best, least] = [y, off];
				}
		return best;
	};
}

/** For the plants' list of what stands where; `first` is where a species' models begin. */
export function yardTrees(arrays: Packed, height: HeightAt, first: readonly number[]): Standing[] {
	const nearest = nearestIn(yardsIn(arrays));
	const crowded = new Map<number, number>();
	const cell = ({ x, z }: Stem) => Math.round(x / CLOSE) * 65536 + Math.round(z / CLOSE);
	const stems = stemsIn(arrays);
	for (const s of stems) crowded.set(cell(s), (crowded.get(cell(s)) ?? 0) + 1);
	return stems.map((s) => {
		const { x, z } = s;
		const room = nearest(s)?.room ?? 4;
		const kind = kindFor(room, chance(x, z + 7));
		const wide = Math.min(room * 1.3, 11) * (0.7 + 0.3 * chance(z, x + 3));
		return {
			...{ x, y: height(x, z) - 0.12, z, turn: chance(x, z + 1) * Math.PI * 2 },
			model: first[SPECIES.indexOf(kind)]! + Math.floor(chance(z, x) * HABIT[kind].models),
			wide: Math.max(wide / Math.min(crowded.get(cell(s))!, 2), 2.4),
			tall: Math.min(5 + room * (0.8 + 0.5 * chance(x + 5, z)), 17)
		};
	});
}
