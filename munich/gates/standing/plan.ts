// Houses on the plan: their outlines as paths, what stands beside them, and how far a point lies
// inside one.
import type { Pt } from '../../city/geo';
import type { Outline } from '../../city/outlines';
import { within } from '../../city/outlines';
import { type Paths, toPath } from '../../bake/clip';
import type { House } from '../../engine/facades/houses';
import { allHouses, gone, once, outlines } from './town';

export type Drawn = House & {
	plan: Pt[][];
	paths: Paths;
	box: readonly [number, number, number, number];
};

const sameSpot = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.005;

/** The corners of a ring; its stretches repeat a point wherever the neighbour changes. */
export const ringOf = (ring: House['rings'][number]): Pt[] => {
	const out: Pt[] = [];
	for (const { ax, az } of ring)
		if (!out.length || !sameSpot(out.at(-1)!, [ax, az])) out.push([ax, az]);
	return out;
};

/** Every house of the map, those that a model stands in for included. */
const mapped = once((): Drawn[] =>
	allHouses().map((h) => {
		const [xs, zs] = [h.rings[0]!.map((s) => s.ax), h.rings[0]!.map((s) => s.az)];
		const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as const;
		const plan = h.rings.map(ringOf);
		return { ...h, plan, paths: plan.map(toPath), box };
	})
);
/** Every house that is drawn as the map has it, not as a model of its own. */
export const drawn = once(() => mapped().filter((h) => !gone().has(h.i)));

/** Things by the squares of a grid their boxes touch. */
export class Grid<T> {
	private readonly cells = new Map<string, T[]>();
	constructor(private readonly size: number) {}
	private span(x0: number, z0: number, x1: number, z1: number, each: (key: string) => void): void {
		for (let i = Math.floor(x0 / this.size); i <= Math.floor(x1 / this.size); i++)
			for (let j = Math.floor(z0 / this.size); j <= Math.floor(z1 / this.size); j++)
				each(`${i},${j}`);
	}
	put(item: T, x0: number, z0: number, x1 = x0, z1 = z0): void {
		this.span(x0, z0, x1, z1, (key) => {
			const cell = this.cells.get(key);
			if (cell) cell.push(item);
			else this.cells.set(key, [item]);
		});
	}
	at(x: number, z: number): readonly T[] {
		return this.cells.get(`${Math.floor(x / this.size)},${Math.floor(z / this.size)}`) ?? [];
	}
	/** All within some metres, and a few farther. */
	near(x: number, z: number, far: number): Set<T> {
		const out = new Set<T>();
		this.span(x - far, z - far, x + far, z + far, (key) => {
			for (const item of this.cells.get(key) ?? []) out.add(item);
		});
		return out;
	}
	lists(): Iterable<readonly T[]> {
		return this.cells.values();
	}
}

const gridOf = (list: readonly Drawn[]) => {
	const grid = new Grid<Drawn>(24);
	for (const h of list) grid.put(h, ...h.box);
	return grid;
};
export const houseGrid = once(() => gridOf(drawn()));
export const mappedGrid = once(() => gridOf(mapped()));

/** Whether a point lies in a house, courtyards left out. */
export const holds = (h: Drawn, x: number, z: number): boolean =>
	x >= h.box[0] &&
	z >= h.box[1] &&
	x <= h.box[2] &&
	z <= h.box[3] &&
	h.plan.filter((ring) => within(ring, x, z)).length === 1;

/** Metres from a point to the nearest wall of an outline. */
export function toWall({ ring }: Pick<Outline, 'ring'>, x: number, z: number): number {
	let best = Infinity;
	ring.forEach(([ax, az], i) => {
		const [bx, bz] = ring[(i + 1) % ring.length]!;
		const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1;
		const t = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, 0), 1);
		best = Math.min(best, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
	});
	return best;
}

const outlineGrid = once(() => {
	const grid = new Grid<Outline>(24);
	for (const o of outlines()) {
		const [xs, zs] = [o.ring.map((p) => p[0]), o.ring.map((p) => p[1])];
		grid.put(o, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
	}
	return grid;
});

/** How deep a point lies in a house that begins at the ground, a model's own included. */
export function deepIn(x: number, z: number): { deep: number; house: number } {
	let best = { deep: 0, house: -1 };
	for (const o of outlineGrid().at(x, z)) {
		if (o.bottom >= 2 || !within(o.ring, x, z)) continue;
		const deep = toWall(o, x, z);
		if (deep > best.deep) best = { deep, house: o.i };
	}
	return best;
}
