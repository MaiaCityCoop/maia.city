// The floor of a yard as a sheet over the map's ground: squares of a metre in the open, of half a
// metre along the walls, so that each corner knows how far the next wall is.
import type { HeightAt } from '../../../city/height';
import type { Pile } from './heap';
import type { Mix } from './mix';
import { CELL, cellAt, type Region } from './region';
import { type Rect, within } from './site';
import { PAVINGS } from './skins';

/** Metres it lies over the ground. */
export const LIFT = 0.025;
/** What the map has already paved with care, or grown: there the yard leaves it alone. */
const OURS = /^(yard|pavement|walk|bank|trail|road|gravel)$/;

/** Squares of the yard's own map that get its own floor. */
export function laid(r: Region, names: readonly string[]): Uint8Array {
	const on = new Uint8Array(r.far.length);
	for (let k = 0; k < on.length; k++)
		on[k] = r.far[k]! > 0 && OURS.test(names[(r.kind[k] ?? 0) - 1] ?? 'yard') ? 1 : 0;
	return on;
}

/** Sky that things take from the floor round their feet, 0 to 1: without it chairs would float. */
const hidden = (things: readonly Rect[], x: number, z: number): number => {
	let most = 0;
	for (const t of things)
		if (Math.abs(t.x - x) < 5 && Math.abs(t.z - z) < 5 && within(t, x, z, 0.3))
			most = Math.max(most, (within(t, x, z) ? 1 : 0.5) * (t.warm ? 0.55 : 1));
	return most;
};

/** Metres to the nearest wall: the squares' own distance would give a wall at a slant steps. */
function toWall({ walls }: Region, x: number, z: number): number {
	let least = 9;
	for (const { s, t } of walls) {
		const u = (x - s.ax) * t[0] + (z - s.az) * t[1];
		const on = Math.min(Math.max(u, 0), s.length);
		least = Math.min(least, Math.hypot(x - s.ax - t[0] * on, z - s.az - t[1] * on));
	}
	return least;
}

/** How much round a corner is the yard's: a soft border has no steps where the map's ground starts. */
function share({ far, wide }: Region, on: Uint8Array, i: number, j: number): number {
	let mine = 0;
	for (let a = -2; a < 2; a++)
		for (let b = -2; b < 2; b++) {
			const k = (j + b) * wide + i + a;
			if (on[k] || !far[k]) mine += 1 / 16;
		}
	return mine;
}

/** Whether a square lies in a gateway: its floor belongs to whoever builds the gateways. */
const inWay = (r: Region, i: number, j: number) =>
	r.mouths.some(({ at: m, way, inside }) => {
		const [x, z] = [r.x0 + (i + 0.5) * CELL - m[0], r.z0 + (j + 0.5) * CELL - m[1]];
		const [along, side] = [x * way.dir[0] + z * way.dir[1], z * way.dir[0] - x * way.dir[1]];
		return (inside ? along < 0 : along > 0) && Math.abs(side) < way.wide / 2 + 0.2;
	});

type Ground = { r: Region; mix: Mix; on: Uint8Array; height: HeightAt; things: readonly Rect[] };

/** The corners of the sheet, each made once. */
class Corners {
	readonly at = { position: [], normal: [], uv: [], aPave: [], aOwn: [], aTrod: [] } as Record<
		string,
		number[]
	>;
	private readonly known = new Map<number, number>();
	private readonly drain: readonly [number, number];
	constructor(private readonly g: Ground) {
		this.drain = this.own(...g.mix.drain);
	}

	/** From the city's measure to the paving's, which lies as the yard's first wall does. */
	private own(x: number, z: number): readonly [number, number] {
		const [c, s] = [Math.cos(this.g.mix.turn), Math.sin(this.g.mix.turn)];
		return [x * c + z * s, -x * s + z * c];
	}

	of(i: number, j: number): number {
		const { r, mix, on, height, things } = this.g;
		const { wide, far, path } = r;
		const key = j * (wide + 1) + i;
		const found = this.known.get(key);
		if (found !== undefined) return found;
		const { at } = this;
		const [x, z] = [r.x0 + i * CELL, r.z0 + j * CELL];
		const four = [key - j - 1, key - j, key - j - wide - 1, key - j - wide];
		const coarse = four.reduce((n, k) => n + Math.max((far[k] ?? 0) - 0.25, 0), 0) / 4;
		const wall = coarse < 4 ? toWall(r, x, z) : coarse;
		const y = height(x, z);
		at.position!.push(x, y + LIFT, z);
		const n = [y - height(x + 1, z), 1, y - height(x, z + 1)];
		const long = Math.hypot(...n);
		at.normal!.push(n[0]! / long, n[1]! / long, n[2]! / long);
		at.uv!.push(...this.own(x - r.yard.at[0], z - r.yard.at[1]));
		at.aPave!.push(PAVINGS[mix.paving], PAVINGS[mix.edge], mix.band, wall);
		at.aOwn!.push(...this.drain, mix.seed, mix.moss);
		const trod = four.reduce((sum, k) => sum + (path[k] ? 0.25 : 0), 0);
		at.aTrod!.push(trod, share(r, on, i, j), hidden(things, x, z));
		const made = at.position!.length / 3 - 1;
		this.known.set(key, made);
		return made;
	}
}

export function floorOf(g: Ground): Pile {
	const { r, on, things } = g;
	const { wide, high, x0, z0, far } = r;
	const corners = new Corners(g);
	const index: number[] = [];
	const quad = (i: number, j: number, size: number) => {
		const [p, q, u, v] = [
			corners.of(i, j),
			corners.of(i, j + size),
			corners.of(i + size, j + size),
			corners.of(i + size, j)
		];
		index.push(p, q, u, p, u, v);
	};
	/** The yard's own squares, and those round them: under the foot of a wall, over the border. */
	const near = (i: number, j: number) => {
		const k = j * wide + i;
		if (on[k]) return true;
		if (!far[k] && inWay(r, i, j)) return false;
		return [1, -1, wide, -wide, wide + 1, wide - 1, -wide + 1, -wide - 1].some((d) => on[k + d]);
	};
	for (let j = 1; j + 2 < high; j += 2)
		for (let i = 1; i + 2 < wide; i += 2) {
			const four = [
				[i, j],
				[i + 1, j],
				[i, j + 1],
				[i + 1, j + 1]
			] as const;
			const middle = [x0 + (i + 1) * CELL, z0 + (j + 1) * CELL] as const;
			const open =
				four.every(([a, b]) => on[b * wide + a] && far[b * wide + a]! > 2.6) &&
				!things.some((t) => within(t, ...middle, 1));
			if (open) quad(i, j, 2);
			else for (const [a, b] of four) if (near(a, b)) quad(a, b, 1);
		}
	const at = Object.entries(corners.at).map(([name, data]) => [
		name,
		{ data: new Float32Array(data), size: SIZES[name]! }
	]);
	return { at: Object.fromEntries(at), index: new Uint32Array(index) };
}
const SIZES: Record<string, number> = {
	...{ position: 3, normal: 3, uv: 2, aPave: 4, aOwn: 4, aTrod: 3 }
};
/** How high the floor lies at a place of the yard, for whatever stands on it. */
export const standing = (r: Region, on: Uint8Array, height: HeightAt) => (x: number, z: number) =>
	height(x, z) + (on[cellAt(r, x, z)] ? LIFT : 0);
