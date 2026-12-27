// What of the houses stops a body, where it is not simply their outline: ways broken through walls,
// masonry that hangs over them, houses that are not there, and those that give way to a moulded
// shape. The engine works these out over the whole map (solid/register.ts); a tile brings its own.
import type { Box } from '../../city/geo';
import { hungOver, type Outline, readOutlines } from '../../city/outlines';
import type { Arrays } from '../../city/pack';
import { type TileId, tileAt } from '../../city/tile';
import type { Until } from '../../engine/stream/houses/solid';
import { openPassages } from '../../engine/landmarks/passages';
import { modelled, unbuilt } from '../../engine/solid/plain';

/** `boxes`: round what hangs over the ways of a tile. */
export type Stops = { arrays: Arrays; until: Until[]; boxes: Box[] };

const boxOf = ({ ring }: Outline): Box => {
	const [xs, zs] = [ring.map(([x]) => x), ring.map(([, z]) => z)];
	return {
		...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
		...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
	};
};
const home = (o: Outline): TileId => {
	const { minX, maxX, minZ, maxZ } = boxOf(o);
	return tileAt((minX + maxX) / 2, (minZ + maxZ) / 2);
};

/** Tells for some houses of the map, in the order they have in a tile, what is special about them. */
export function stopsOf(map: Arrays): (id: TileId, houses: readonly number[]) => Stops {
	const list = readOutlines(map);
	openPassages(list);
	const [gone, until] = [unbuilt(list), modelled(list)];
	const by = new Map(list.map((o) => [o.i, o]));
	const hung = Map.groupBy(hungOver(list), home);
	return (id, houses) => {
		const [shut, cutAt, cut, over]: number[][] = [[], [], [], []];
		const gives: Until[] = [];
		houses.forEach((i, own) => {
			const o = by.get(i)!;
			if (gone.has(i)) shut!.push(own);
			else if (o.walls) {
				cutAt!.push(own, o.walls.length / 4);
				cut!.push(...o.walls);
			}
			const it = until.get(i);
			if (it) gives.push([own, it.name, Number.isFinite(it.loose) ? it.loose : -1]);
		});
		for (const { ring, base, bottom, top } of hung.get(id) ?? []) {
			const low = bottom > 0 ? base + bottom : base - 3;
			over!.push(low, base + top, ring.length, ...ring.flat());
		}
		return {
			until: gives,
			boxes: (hung.get(id) ?? []).map(boxOf),
			arrays: {
				noStop: new Uint16Array(shut!),
				cutAt: new Uint16Array(cutAt!),
				cut: new Float32Array(cut!),
				over: new Float32Array(over!)
			}
		};
	};
}
