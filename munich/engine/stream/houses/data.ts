// The file of one tile, read back into houses. A house is never cut: it lies in the tile of its
// middle. Beside its own houses a tile holds copies of the few of its neighbours that share a
// gateway with them. The land is in the file too, only where a house asks for it: a worker has no
// map of heights, and so no tile has to wait for one.
import type { Arrays } from '../../../city/pack';
import type { HeightAt } from '../../../city/height';
import type { Footing, Piece } from '../../facades/foot';
import { type Baked, type House, readHouses } from '../../facades/houses';
import { type WayIn, waysIn } from '../../yards/plan';
import { unwound } from '../wire';
import type { Until } from './solid';

export type HouseMeta = {
	/** Its own houses; the copies come after them. */
	own: number;
	/** The box round all that belongs to it, metres. */
	box: { minX: number; minZ: number; maxX: number; maxZ: number };
	/** Houses that give way once something is moulded in their place. */
	until?: Until[];
	/** The part that takes the place of all of them where it stands (bake/tiles/cut.ts). */
	instead?: string;
};
/** How the houses of a tile were numbered in the whole city. */
export type Known = { ids: Uint16Array };
export type HouseTile = {
	meta: HouseMeta;
	/** Its own houses, with the land they stand on. */
	houses: House[];
	/** All of them, by their number in this file. */
	all: House[];
	baked: Baked;
	sheds: Int32Array;
	known: Known;
	/** What stops a body and is not simply an outline (bake/tiles/solid.ts). */
	special: Record<'noStop' | 'cutAt' | 'cut' | 'over', Uint16Array | Float32Array>;
};

/** Numbers per piece of a ground floor: from, to, lift, top. */
export const FOOT = 4;
export const ROLES = ['shops', 'plain', 'bare'] as const;
/** Bits beside a piece's role. */
export const BITS = { door: 4, ground: 8, over: 16 } as const;

/** The ground floors that are more than one level piece, by house and front. */
function footings(a: Arrays): Map<number, Map<number, Footing>> {
	const out = new Map<number, Map<number, Footing>>();
	const { footAt, footLift, foot, footKind, footOver } = a as unknown as {
		footAt: Uint16Array;
		footLift: Float32Array;
		foot: Float32Array;
		footKind: Uint8Array;
		footOver: Float32Array;
	};
	let [piece, over] = [0, 0];
	for (let k = 0; k < footLift.length; k++) {
		const [house, front, many] = footAt.subarray(k * 3, k * 3 + 3) as unknown as number[];
		const rows = Array.from({ length: many! }, () => {
			const [from, to, lift, top] = foot.subarray(piece * FOOT, piece * FOOT + FOOT);
			const bits = footKind[piece++]!;
			const own = bits & BITS.over ? footOver.subarray(over * 2, ++over * 2) : undefined;
			return { from: from!, to: to!, lift: lift!, top: top!, bits, own };
		});
		const footing: Footing = {
			lift: footLift[k]!,
			foot: ({ grid, length }) =>
				rows.length
					? rows.map(
							({ from, to, lift, top, bits, own }, n): Piece => ({
								...{ from, lift, n, role: ROLES[bits & 3]!, door: !!(bits & BITS.door) },
								to: n === rows.length - 1 ? length : to,
								top: bits & BITS.ground ? grid.ground : top,
								...(own && { over: { from: own[0]!, to: own[1]!, above: grid.ground } })
							})
						)
					: undefined
		};
		const fronts = out.get(house!) ?? new Map<number, Footing>();
		out.set(house!, fronts.set(front!, footing));
	}
	return out;
}

/** The ground under each gateway, told in the order in which its floor asks for it. */
function beds(a: Arrays): (way: WayIn) => HeightAt {
	const [many, all] = [a.bedMany!, a.bed!];
	const first = [0];
	for (const n of many) first.push(first.at(-1)! + n);
	return (way) => {
		const known = new Map<string, number>();
		return (x, z) => {
			const key = spotKey(x, z);
			let y = known.get(key);
			if (y !== undefined) return y;
			if (known.size >= many[way.id]!) throw new Error('a gateway asks for ground it never saw');
			y = way.low + all[first[way.id]! + known.size]! / 1000;
			known.set(key, y);
			return y;
		};
	};
}
export const spotKey = (x: number, z: number): string =>
	`${Math.round(x * 1000)},${Math.round(z * 1000)}`;

/** A tile's houses know their floors already; whoever asks for more would get a wrong answer. */
const noLand: HeightAt = () => {
	throw new Error('a tile holds no map of heights');
};

export function readTile({ arrays: a, meta }: { arrays: Arrays; meta: HouseMeta }): HouseTile {
	const words = a as unknown as Record<string, Uint8Array>;
	const baked = {
		...a,
		points: unwound(words.points!, Int32Array, 2),
		roofAt: unwound(words.roofAt!, Uint32Array, 2),
		roofXZ: unwound(words.roofXZ!, Int32Array, 2),
		roofIndex: unwound(words.roofIndex!, Uint16Array)
	} as unknown as Baked;
	const all = readHouses(baked as unknown as Arrays);
	const land = a.wayLand as Float32Array;
	const ways = waysIn(a).map((way, k): WayIn => {
		const [low, far, steps] = land.subarray(k * 3, k * 3 + 3);
		return { ...way, low: low!, far: far!, steps: steps! };
	});
	const [by, feet, under] = [new Map<number, WayIn[]>(), footings(a), beds(a)];
	for (const way of ways) for (const i of way.houses) by.set(i, [...(by.get(i) ?? []), way]);
	for (const h of all) {
		const own = feet.get(h.i);
		h.land = { height: noLand, ways: by.get(h.i) ?? [], under };
		h.feet = (front) => own?.get(front) ?? LEVEL;
	}
	const known = { ids: a.ids as Uint16Array };
	return {
		...{ meta, all, houses: all.slice(0, meta.own), baked, known },
		sheds: a.sheds as Int32Array,
		special: a as unknown as HouseTile['special']
	};
}
/** A ground floor of one level piece. */
const LEVEL: Footing = { lift: 0, foot: () => undefined };
