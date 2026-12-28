// The lawns of every tile: what engine/meadow works out from the whole map's triangles while
// somebody walks, worked out here once.
import { WORLD } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import type { TileId } from '../../../city/tile';
import { cols, gapOf, NONE, rows, STEP } from '../../../engine/meadow/lying';
import { coverOf, SIDE, TILE } from '../../../engine/meadow/wide';
import { WHOLE } from '../../../engine/stream/ground/data';
import { BLOCK, NOWHERE } from '../../../engine/stream/ground/lawns';
import type { Homes } from './cells';

type Parts = Map<TileId, Arrays>;
const gather = <T>(all: Map<TileId, T[]>, id: TileId, it: T) => {
	const list = all.get(id);
	if (list) list.push(it);
	else all.set(id, [it]);
};

/** Where grass grows, by whole tiles. */
export function patches(map: Arrays, homes: Homes): Parts {
	const cover = coverOf(map);
	type Own = { at: [number, number, number]; bits?: Uint8Array };
	const all = new Map<TileId, Own[]>();
	for (let j = WORLD.minZ / TILE - 1; j <= WORLD.maxZ / TILE; j++)
		for (let i = WORLD.minX / TILE - 1; i <= WORLD.maxX / TILE; i++) {
			const patch = cover(i, j);
			if (!patch?.share) continue;
			const id = homes.at((i + 0.5) * TILE, (j + 0.5) * TILE).slice(0, WHOLE);
			gather(all, id, {
				at: [i + 512, j + 512, Math.round(patch.share * SIDE * SIDE)],
				...(typeof patch.points !== 'number' && { bits: patch.points })
			});
		}
	return new Map(
		[...all].map(([id, own]) => {
			const drawn = own.filter(({ bits }) => bits);
			const lawn = new Uint8Array((drawn.length * SIDE * SIDE) / 8);
			drawn.forEach(({ bits }, k) => void lawn.set(bits!, (k * SIDE * SIDE) / 8));
			let slot = 0;
			const lawnAt = own.flatMap(({ at, bits }) => [...at, bits ? slot++ : NOWHERE]);
			return [id, { lawnAt: Uint16Array.from(lawnAt), lawn }];
		})
	);
}

/** How far the ground lies off the land under lawns, by whole tiles. */
export function gaps(map: Arrays, land: HeightAt, homes: Homes): Parts {
	const point = gapOf(map, land);
	const all = new Map<TileId, { at: [number, number]; own: Int16Array }[]>();
	for (let bj = 0; bj * BLOCK < rows; bj++)
		for (let bi = 0; bi * BLOCK < cols; bi++) {
			const own = Int16Array.from({ length: BLOCK * BLOCK }, (_, k) => {
				const [i, j] = [bi * BLOCK + (k % BLOCK), bj * BLOCK + Math.floor(k / BLOCK)];
				return i < cols && j < rows ? point(i, j) : NONE;
			});
			if (own.every((v) => v === NONE)) continue;
			const middle = (b: number, from: number) => from + (b + 0.5) * BLOCK * STEP;
			const id = homes.at(middle(bi, WORLD.minX), middle(bj, WORLD.minZ)).slice(0, WHOLE);
			gather(all, id, { at: [bi, bj] as [number, number], own });
		}
	return new Map(
		[...all].map(([id, own]) => {
			const gap = new Int16Array(own.length * BLOCK * BLOCK);
			own.forEach((it, k) => void gap.set(it.own, k * BLOCK * BLOCK));
			return [id, { gapAt: Uint16Array.from(own.flatMap(({ at }) => at)), gap }];
		})
	);
}
