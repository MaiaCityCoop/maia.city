// The walls of the whole city's rivers, triangle by triangle to the tile in which its middle lies.
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type TileId, tileAt } from '../../../city/tile';
import { apart } from '../../../engine/eisbach/seam';
import type { Sheet } from '../../../engine/water/sheet';
import { type Drawn, wallParts } from '../../../engine/water/walls';
import { ALONG, GRAIN, UP, WORDS } from '../../../engine/stream/water/data';
import { QUARTER } from '../../../engine/stream/ground/data';

export type Walls = {
	from: [number, number, number];
	/** First those that stand always, then those that go where the Eisbach wave brings its own. */
	always: number;
	words: number[];
	up: number[];
	index: number[];
};
type Triangle = readonly [number, number, number];

export function wholeWalls(sheet: Sheet, drawn?: Drawn): BufferGeometry {
	return mergeGeometries(wallParts(sheet, drawn));
}

const lists = (g: BufferGeometry) =>
	[
		g.getAttribute('position').array,
		g.getAttribute('aStone').array,
		g.getAttribute('normal').array
	] as const;
const trianglesOf = (g: BufferGeometry): Triangle[] => {
	const index = g.index!.array;
	return Array.from({ length: index.length / 3 }, (_, i) => [
		index[i * 3]!,
		index[i * 3 + 1]!,
		index[i * 3 + 2]!
	]);
};
/** A triangle by the place of its corners: the same one in both ways to build them. */
const nameOf = (at: ArrayLike<number>, three: Triangle): string =>
	three.map((i) => [0, 1, 2].map((k) => at[i * 3 + k]).join()).join(' ');

export function wallTiles(sheet: Sheet): Map<TileId, Walls> {
	const all = wholeWalls(sheet);
	const [at, stone, up] = lists(all);
	const own = wholeWalls(sheet, (x, z) => !apart.holds(x, z));
	const stays = new Set(
		trianglesOf(own).map((three) => nameOf(own.getAttribute('position').array, three))
	);
	const homes = new Map<TileId, { always: Triangle[]; aside: Triangle[] }>();
	for (const three of trianglesOf(all)) {
		const [x, z] = [0, 2].map((k) => three.reduce((n, i) => n + at[i * 3 + k]!, 0) / 3);
		const id = tileAt(x!, z!, QUARTER);
		if (!homes.has(id)) homes.set(id, { always: [], aside: [] });
		homes.get(id)![stays.has(nameOf(at, three)) ? 'always' : 'aside'].push(three);
	}
	return new Map(
		[...homes].map(([id, { always, aside }]) => {
			const three = [...always, ...aside];
			return [id, { ...cornersOf([at, stone, up], three), always: always.length * 3 }];
		})
	);
}

function cornersOf([at, stone, up]: ReturnType<typeof lists>, three: Triangle[]) {
	const [low, high] = [
		[Infinity, Infinity, Infinity],
		[-Infinity, -Infinity, -Infinity]
	];
	for (const i of three.flat())
		for (let k = 0; k < 3; k++) {
			low[k] = Math.min(low[k]!, at[i * 3 + k]!);
			high[k] = Math.max(high[k]!, at[i * 3 + k]!);
		}
	const from = low.map((v, k) => Math.round((v + high[k]!) / 2)) as [number, number, number];
	const known = new Map<number, number>();
	const out = { from, words: [] as number[], up: [] as number[], index: [] as number[] };
	for (const i of three.flat()) {
		if (!known.has(i)) {
			known.set(i, known.size);
			const place = [0, 1, 2].map((k) => Math.round((at[i * 3 + k]! - from[k]!) / GRAIN));
			if (place.some((v) => Math.abs(v) > 32767)) throw new Error('a wall reaches out of its tile');
			const [along, over, high_] = [0, 1, 2].map((k) => stone[i * 3 + k]!);
			const kind = Math.round(high_! / 100);
			out.words.push(
				...place,
				Math.round(along! * ALONG),
				...[over!, high_! - kind * 100].map((v) => Math.round(v * UP)),
				kind
			);
			out.up.push(...[0, 1, 2].map((k) => Math.round(up[i * 3 + k]! * 127)));
		}
		out.index.push(known.get(i)!);
	}
	if (out.words.length / WORDS !== known.size) throw new Error('a corner is told in seven numbers');
	return out;
}
