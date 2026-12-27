// The woods of the walk as dense as they are. The map knows the trees somebody has counted, which
// leaves the slope below Bogenhausen and the Herzogpark as open as an orchard. On the high bank and
// wherever crowns nearly close already, beeches, maples and limes fill the gaps, half of them young and thin under the old ones.
import type { Arrays } from '../../../city/pack';
import type { Shade } from '../../meadow/city';
import { SPECIES, type Species } from '../../plants/species';
import { woodOf } from './green';
import { LIES, soft, STEP } from './grid';
import { ease, type Land, lumps } from './land';
import { atWalk, between, HOME, SLOPE, toTrodden } from './plan';
import { Trunks } from './ways';

/** Metres between two places that are asked for a tree. */
const CELL = 3.8;
const MIX: readonly [Species, number][] = [
	['hornbeam', 0.34],
	['maple', 0.66],
	['lime', 0.84],
	['robinia', 0.93],
	['birch', 1]
];
type Grown = Shade & { kind: Species };

const dice = (x: number, z: number, n: number): number => {
	const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
	return v - Math.floor(v);
};

/** 1 on the high bank, 0 on the level land above and below it. */
function onSlope(x: number, z: number): number {
	const [, , foot, crest] = between(SLOPE, z) as [number, number, number, number];
	const ends = ease(-1240, -1160, z) * ease(600, 540, z);
	return 0.95 * ends * ease(foot - 9, foot + 5, x) * ease(crest + 9, crest - 4, x);
}

/** Every tree that is missing: in a wood, off paths, streets and water, clear of other trunks;
 * in pieces of some milliseconds. */
export function* missing(land: Land, trees: readonly Shade[]): Generator<void, Grown[]> {
	const { grid } = land;
	const crowns = woodOf(trees);
	const out: Grown[] = [];
	const trunks = new Trunks(trees);
	const last = HOME[0]![0];
	for (let v = HOME.at(-1)![0] + 4, row = 0; v < last; v += CELL, row++) {
		if (row % 8 === 0) yield;
		const [, west, east] = between(HOME, v) as [number, number, number];
		for (let u = Math.ceil(west / CELL) * CELL; u < east; u += CELL) {
			const luck = (n: number) => dice(u, v, n);
			const [x, z] = [u + (0.1 + 0.8 * luck(1)) * CELL, v + (0.1 + 0.8 * luck(2)) * CELL];
			const i = grid.index(Math.round(x / STEP), Math.round(z / STEP));
			if (i < 0 || !atWalk(x, z, 2) || !soft(grid.lies[i]!) || grid.share[i]! < 16) continue;
			if (grid.hard[i]! < 35 || grid.wet[i]! < 30 || land.toPath(x, z) < 1.5) continue;
			// Clearings stay; a wood is no plantation.
			const deep = Math.max(onSlope(x, z), (z < -1250 ? 0.8 : 0.4) * ease(0.1, 0.6, crowns(x, z)));
			const mapped = grid.lies[i] === LIES.wood ? 0.8 : 0;
			const much = grid.lies[i] === LIES.sand ? 0 : Math.max(deep, mapped);
			if (luck(3) > much * (1 + 0.6 * lumps(x, z, 34, 61)) || toTrodden(x, z) < 6) continue;
			const old = luck(4) < 0.4;
			const apart = old ? 4.6 : 3;
			const near = [...trunks.near(x, z)].some((t) => Math.hypot(t.x - x, t.z - z) < apart);
			if (near) continue;
			const tall = old ? 15 + 10 * luck(5) : 5.5 + 7 * luck(5);
			const wide = tall * (0.34 + 0.16 * luck(6));
			const kind = MIX.find(([, most]) => luck(7) <= most)![0];
			const tree = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, tall, wide, kind };
			trunks.add(tree);
			out.push(tree);
		}
	}
	return out;
}

/** The map's list with these after its own trees; lamps and benches follow those. */
export function planted(props: Arrays, more: readonly Grown[]): Arrays {
	const [at, trees] = [props.at as Int32Array, props.trees as Uint16Array];
	const own = trees.length;
	const grown = new (at.constructor as Int32ArrayConstructor)(at.length + more.length * 3);
	grown.set(at.subarray(0, own));
	grown.set(at.subarray(own), own + more.length * 3);
	const sizes = new (trees.constructor as Uint16ArrayConstructor)(own + more.length * 3);
	sizes.set(trees);
	more.forEach(({ x, z, tall, wide, kind }, k) => {
		grown.set([at[0]!, Math.round(x * 100), Math.round(z * 100)], own + k * 3);
		sizes.set([SPECIES.indexOf(kind), Math.round(tall * 10), Math.round(wide * 10)], own + k * 3);
	});
	return { ...props, at: grown, trees: sizes } as Arrays;
}
