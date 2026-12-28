// All trees and shrubs of the city as one short list (engine/stream/green/trees.ts), those behind the
// houses among them. It lies in the order of the tiles, so what grows in one is a piece of it.
import type { Arrays } from '../../../city/pack';
import { boxOf, tileAt, tilesIn } from '../../../city/tile';
import { SPECIES } from '../../../engine/plants/species';
import {
	BEHIND,
	BRINGS,
	cellOf,
	cornerOf,
	type TreesFile
} from '../../../engine/stream/green/trees';
import { wound } from '../../../engine/stream/wire';
import { yardTrees } from '../../../engine/yards/court/trees';
import { CLEARS, type Green } from './map';

/** One tree: its place, height and width in centimetres, its species and whom it gives way to. */
type Tree = { x: number; z: number; tall: number; wide: number; kind: number; whose: number };
const spotOf = ({ x, z }: Pick<Tree, 'x' | 'z'>) => `${x},${z}`;

/** The trees and the shrubs of a map. */
function listed(arrays: Arrays): Tree[] {
	const { at, trees, bushAt, bushes } = arrays as Record<string, ArrayLike<number>>;
	const tree = (x: number, z: number, sizes: ArrayLike<number>, i: number): Tree => ({
		...{ x, z, kind: sizes[i * 3]!, whose: 0 },
		...{ tall: sizes[i * 3 + 1]! * 10, wide: sizes[i * 3 + 2]! * 10 }
	});
	return [
		...Array.from({ length: trees!.length / 3 }, (_, i) =>
			tree(at![i * 3 + 1]!, at![i * 3 + 2]!, trees!, i)
		),
		...Array.from({ length: bushes!.length / 3 }, (_, i) =>
			tree(bushAt![i * 2]!, bushAt![i * 2 + 1]!, bushes!, i)
		)
	];
}

/** Those behind the houses, which only the bake of the houses knows. */
function behind(arrays: Arrays): Tree[] {
	const first = SPECIES.map((_, kind) => kind * 100);
	return yardTrees(arrays, () => 0, first).map(({ x, z, model, tall, wide }) => ({
		...{ x: Math.round(x * 100), z: Math.round(z * 100), whose: 0 },
		kind: Math.floor(model / 100) | BEHIND,
		...{ tall: Math.round(tall * 100), wide: Math.round(wide * 100) }
	}));
}

/** What stands in the whole city, and what stands in the place of each part that is not there. */
export function allTrees({ raw, baked }: Green): Tree[] {
	const all = [...listed(baked.props.arrays), ...behind(baked.buildings.arrays)];
	const mapped = listed(raw);
	const known = new Set(mapped.map(spotOf));
	const taken = new Map<string, Tree>();
	Object.values(CLEARS).forEach((clear, k) => {
		const left = listed(clear(raw));
		const stays = new Set(left.map(spotOf));
		for (const tree of mapped) {
			if (stays.has(spotOf(tree))) continue;
			const it = taken.get(spotOf(tree)) ?? { ...tree };
			it.whose |= 1 << k;
			taken.set(spotOf(tree), it);
		}
		const brought = new Set(left.map(spotOf).filter((spot) => !known.has(spot)));
		for (const tree of all) if (brought.has(spotOf(tree))) tree.whose |= 1 << (k + BRINGS);
	});
	return [...all, ...taken.values()];
}

export function treesFile(green: Green): TreesFile {
	const { height } = green;
	const by = Map.groupBy(allTrees(green), ({ x, z }) => tileAt(x / 100, z / 100));
	const tiles = tilesIn().filter((id) => by.has(id));
	const left = [...by.keys()].filter((id) => !tiles.includes(id));
	const row: Tree[] = [];
	const spots: [number, number][] = [];
	const ids = [...tiles, ...left];
	for (const id of ids) {
		const [x0, z0] = cornerOf(boxOf(id));
		const square = (t: Tree) => cellOf(t.x - x0, t.z - z0);
		by.get(id)!.sort((a, b) => square(a) - square(b) || a.x - b.x);
		for (const t of by.get(id)!) {
			row.push(t);
			spots.push([t.x - x0, t.z - z0]);
		}
	}
	// A trunk stands a hand deep in the ground, so no gap opens on a slope.
	const y = row.map(({ x, z }) => Math.round((height(x / 100, z / 100) - 0.12) * 100));
	return {
		meta: {
			tiles: ids.map((id) => ({ id, many: by.get(id)!.length })),
			takers: Object.keys(CLEARS)
		},
		arrays: {
			x: wound(spots.map(([x]) => x)),
			z: wound(spots.map(([, z]) => z)),
			// Below zero it goes on at the upper end of sixteen bits, as in the list it is read into.
			y: wound(y.map((v) => v & 0xffff)),
			tall: wound(row.map(({ tall }) => tall)),
			wide: wound(row.map(({ wide }) => wide)),
			kind: Uint8Array.from(row, ({ kind }) => kind),
			whose: Uint8Array.from(row, ({ whose }) => whose)
		}
	};
}
