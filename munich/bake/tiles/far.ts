// The whole city in one small file: every house on a grid of a metre, with the plain roof that comes
// closest to its own. It is the first thing a page shows, and what stands behind everything finer.
import type { Pt } from '../../city/geo';
import type { Arrays } from '../../city/pack';
import type { TileId } from '../../city/tile';
import type { Baked, House, Stretch } from '../../engine/facades/houses';
import { frontsOf } from '../../engine/facades/layout';
import { Rooftop } from '../../engine/facades/rooftop';
import { COVERS } from '../../engine/facades/styles';
import { lidOver, type Shape, SHAPES, type Slab } from '../../engine/stream/houses/lid';
import { HIGH, TURN } from '../../engine/stream/houses/far';
import { wound } from '../../engine/stream/wire';
import { homeOf } from './cut';
import type { Town } from './town';

/** Square metres below which a hut is not worth its bytes from half a kilometre away; and a yard. */
const LEAST = { house: 24, yard: 60 };
/** Metres a corner may lie beside the line between its neighbours before it counts. */
const BENT = 0.8;

type Corner = { x: number; z: number; from: number };
type Outer = { ring: Pt[]; hidden: boolean[] };

export const areaOf = (ring: readonly Pt[]): number =>
	Math.abs(
		ring.reduce((sum, [x, z], i) => {
			const [u, v] = ring[(i + 1) % ring.length]!;
			return sum + (x * v - u * z) / 2;
		}, 0)
	);

/** How far a corner lies beside the line of its two neighbours. */
function beside(a: Corner, p: Corner, b: Corner): number {
	const [dx, dz] = [b.x - a.x, b.z - a.z];
	const long = Math.hypot(dx, dz);
	if (long < 1e-6) return 0;
	return Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) / long;
}

/** A ring on the grid with only the corners one sees, and which of its walls a neighbour hides. */
function plain(row: readonly Stretch[], h: House): Outer {
	const all = row.map((s, from): Corner => ({ x: Math.round(s.ax), z: Math.round(s.az), from }));
	const corners = all.filter((p, i) => {
		const last = all[(i + all.length - 1) % all.length]!;
		return p.x !== last.x || p.z !== last.z;
	});
	while (corners.length > 3) {
		const n = corners.length;
		const off = corners.map((p, i) => beside(corners[(i + n - 1) % n]!, p, corners[(i + 1) % n]!));
		const least = off.indexOf(Math.min(...off));
		if (off[least]! >= BENT) break;
		corners.splice(least, 1);
	}
	const high = h.eaves - h.bottom;
	const hides = (s: Stretch) => s.facing === 'joined' && s.cover > high - 0.6;
	const hidden = corners.map(({ from }, i) => {
		let [all, shut] = [0, 0];
		const to = corners[(i + 1) % corners.length]!.from;
		for (let k = from; ; k = (k + 1) % row.length) {
			if (k === to && all > 0) break;
			all += row[k]!.length;
			if (hides(row[k]!)) shut += row[k]!.length;
			if ((k + 1) % row.length === to) break;
		}
		return shut > all * 0.85;
	});
	return { ring: corners.map(({ x, z }): Pt => [x, z]), hidden };
}

/** The height of a plain roof at a place, as a share of its rise; none beside it. */
function upAt(slabs: readonly Slab[], x: number, z: number): number | undefined {
	for (const { spots, faces, wall } of slabs) {
		if (wall) continue;
		for (let i = 0; i < faces.length; i += 3) {
			const [a, b, c] = [spots[faces[i]!]!, spots[faces[i + 1]!]!, spots[faces[i + 2]!]!];
			const all = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
			if (Math.abs(all) < 1e-6) continue;
			const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (z - a[1])) / all;
			const w = ((b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1])) / all;
			if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue;
			return a[2] * (1 - v - w) + b[2] * v + c[2] * w;
		}
	}
	return undefined;
}

export type Lid = { shape: Shape; turn: number; off: number };

/** The plain roof nearest to the real one, and how many metres they are apart on average. */
export function lidFor(h: House, c: Baked, rings: Pt[][]): Lid {
	const rise = h.top - h.eaves;
	const roof = new Rooftop(h, c);
	const [xs, zs] = [rings[0]!.map(([x]) => x), rings[0]!.map(([, z]) => z)];
	const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
	const seen: [x: number, z: number, y: number][] = [];
	for (let i = 0; i < 7; i++)
		for (let j = 0; j < 7; j++) {
			const [x, z] = [x0 + ((x1 - x0) * (i + 0.5)) / 7, z0 + ((z1 - z0) * (j + 0.5)) / 7];
			const y = roof.at(x, z);
			if (y !== null) seen.push([x, z, y]);
		}
	const offOf = (shape: Shape, turn: number): number => {
		const slabs = lidOver(rings, shape, (turn / TURN) * Math.PI);
		const all = seen.map(([x, z, y]) => (upAt(slabs, x, z) ?? 0) * rise - y);
		return Math.sqrt(all.reduce((sum, d) => sum + d * d, 0) / Math.max(all.length, 1));
	};
	let best: Lid = { shape: 'flat', turn: 0, off: offOf('flat', 0) };
	const to = (shape: Shape, turn: number) => {
		const off = offOf(shape, turn);
		if (off < best.off - 0.05) best = { shape, turn, off };
	};
	if (h.cover === 'deck' || rise < 1) return best;
	to('level', 0);
	if (rings.length > 1) return best;
	const turns = new Set<number>();
	rings[0]!.forEach(([x, z], i, ring) => {
		const [u, v] = ring[(i + 1) % ring.length]!;
		if (Math.hypot(u - x, v - z) < 4) return;
		const turn = Math.round((Math.atan2(v - z, u - x) / Math.PI) * TURN + 2 * TURN) % TURN;
		turns.add(turn).add((turn + TURN / 2) % TURN);
	});
	for (const turn of turns) for (const shape of ['gable', 'hip'] as const) to(shape, turn);
	return best;
}

/** How much of what one sees of a house's walls is glass. */
function glassOf(h: House): number {
	let [wall, glass] = [0, 0];
	for (const { length, facing, grid } of frontsOf(h)) {
		if (facing === 'joined') continue;
		wall += length * (h.eaves - h.bottom);
		glass += grid.columns * (grid.storeys + 1 - grid.first) * 4 * grid.window[0] * grid.window[1];
	}
	return wall ? glass / wall : 0;
}

const short = ([r, g, b]: readonly number[]): number =>
	(Math.round((r! * 31) / 255) << 11) |
	(Math.round((g! * 63) / 255) << 5) |
	Math.round((b! * 31) / 255);

export type FarHouse = { h: House; rings: Pt[][]; hidden: boolean[][]; lid: Lid };

/** The houses worth showing from afar, tile by tile and from west to east in each. */
export function farHouses({ houses, arrays, taken }: Town, tiles: readonly TileId[]): FarHouse[][] {
	const c = arrays as unknown as Baked;
	const by = new Map<TileId, FarHouse[]>(tiles.map((id) => [id, []]));
	for (const h of houses) {
		const all = h.rings.map((row) => plain(row, h));
		const [first, ...yards] = all;
		if (first!.ring.length < 3 || areaOf(first!.ring) < LEAST.house) continue;
		const kept = [first!, ...yards.filter(({ ring }) => areaOf(ring) > LEAST.yard)];
		const rings = kept.map(({ ring }) => ring);
		const lid = lidFor(h, c, rings);
		by.get(homeOf(h, taken))!.push({ h, rings, hidden: kept.map(({ hidden }) => hidden), lid });
	}
	for (const list of by.values()) list.sort((a, b) => a.rings[0]![0]![0] - b.rings[0]![0]![0]);
	return [...by.values()];
}

/** The file: numbers in the order of the houses, each kind in a list of its own. */
export function farFile(town: Town, tiles: readonly TileId[]): { arrays: Arrays; all: FarHouse[] } {
	const byTile = farHouses(town, tiles);
	const all = byTile.flat();
	const spots = all.flatMap(({ rings }) => rings.flat());
	const height = (y: number) => Math.round(y / HIGH);
	const held = (n: number) => Math.min(Math.max(n, 0), 255);
	const shut = all.flatMap(({ hidden }) => hidden.flat());
	const bits = new Uint8Array(Math.ceil(shut.length / 8));
	shut.forEach((it, i) => {
		if (it) bits[i >> 3]! |= 1 << (i & 7);
	});
	return {
		all,
		arrays: {
			many: new Uint16Array(byTile.map((list) => list.length)),
			rings: new Uint8Array(all.map(({ rings }) => rings.length)),
			corners: new Uint8Array(all.flatMap(({ rings }) => rings.map((r) => r.length))),
			x: wound(spots.map(([x]) => x)),
			z: wound(spots.map(([, z]) => z)),
			hidden: bits,
			base: wound(all.map(({ h }) => height(h.base + h.bottom))),
			high: new Uint8Array(all.map(({ h }) => held(height(h.eaves - h.bottom)))),
			rise: new Uint8Array(all.map(({ h }) => held(height(h.top - h.eaves)))),
			shape: new Uint8Array(all.map(({ lid }) => SHAPES.indexOf(lid.shape))),
			turn: new Uint8Array(all.map(({ lid }) => lid.turn)),
			wall: new Uint16Array(all.map(({ h }) => short(h.wall))),
			roof: new Uint16Array(all.map(({ h }) => short(h.roof))),
			cover: new Uint8Array(all.map(({ h }) => COVERS.indexOf(h.cover))),
			glass: new Uint8Array(all.map(({ h }) => Math.round(glassOf(h) * 31)))
		}
	};
}
