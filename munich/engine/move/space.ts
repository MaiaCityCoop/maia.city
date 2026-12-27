// Where one can be: floors under the feet, walls, arches, trunks, rooms one may enter and vehicles
// one may not walk through. Every way of moving asks this one object, so what stops a walker also
// stops a bicycle and a drone.
import { PROPS } from '../../city/layers';
import type { HeightAt } from '../../city/height';
import type { Outline } from '../../city/outlines';
import type { Baked } from '../parts';
import { RANK, readStreets } from '../traffic/network/streets';
import { lintels } from './arches';
import { Grid } from './grid';
import { blockOf, newTouch, type Post, Solids, type Touch } from './solids';
import { clamp } from './wish';

/** Asphalt lies this much lower than the pavement beside it. */
const KERB = 0.1;
/** The highest step a foot takes without being asked. */
export const STEP = 0.38;
/** Metres under the street from which on a place can only be in a station. */
const DEEP = 1.2;

/**
 * An inside: a church, a station. It answers only for its own ground and says null elsewhere, in
 * the city's metres. Floors may lie above each other, so the height of the feet is asked too.
 */
export type Indoors = {
	/** The highest floor not above `y`. */
	floor(x: number, y: number, z: number): number | null;
	/** Whether a body may be here; null where this inside has no say. */
	free(x: number, y: number, z: number): boolean | null;
	/** The ceiling over a place, for whoever flies. */
	ceiling?(x: number, y: number, z: number): number | null;
	/** Metres a second at which the floor itself moves: an escalator, a moving walkway. */
	carry?(x: number, y: number, z: number, out: { x: number; z: number }): void;
};

/** A vehicle as others meet it: a box on the ground, `half` as long and `wide` half as wide. */
export type Box = {
	x: number;
	y: number;
	z: number;
	fx: number;
	fz: number;
	half: number;
	wide: number;
	tall: number;
};

export type Spot = { x: number; y: number; z: number };

/** The carriageways as bands around their middle lines. */
class Roads {
	private readonly grid: Grid;
	private readonly bands: Float32Array;

	constructor(baked: Baked) {
		const bands: number[] = [];
		for (const { kind, width, line } of readStreets(baked)) {
			if (!(RANK[kind]! > 1)) continue;
			for (let i = 1; i < line.length; i++) bands.push(...line[i - 1]!, ...line[i]!, width / 2);
		}
		this.bands = new Float32Array(bands);
		const boxes = new Float32Array((bands.length / 5) * 4);
		for (let i = 0; i < bands.length / 5; i++) {
			const [ax, az, bx, bz, r] = this.bands.subarray(i * 5, i * 5 + 5);
			boxes.set([Math.min(ax!, bx!) - r!, Math.min(az!, bz!) - r!], i * 4);
			boxes.set([Math.max(ax!, bx!) + r!, Math.max(az!, bz!) + r!], i * 4 + 2);
		}
		this.grid = new Grid(boxes);
	}

	/** 1 on a carriageway, 0 beside it, and in between over the width of a kerb stone. */
	on(x: number, z: number): number {
		const { grid, bands } = this;
		let deep = 0;
		const n = grid.near(x, z, 0.2);
		for (let k = 0; k < n; k++) {
			const i = grid.found[k]! * 5;
			const [ax, az] = [bands[i]!, bands[i + 1]!];
			const [ex, ez] = [bands[i + 2]! - ax, bands[i + 3]! - az];
			const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1);
			const d = Math.hypot(x - ax - ex * t, z - az - ez * t);
			deep = Math.max(deep, (bands[i + 4]! - d) / 0.24 + 0.5);
		}
		return Math.min(deep, 1);
	}
}

/** Trunks and posts from the map: what stands on the pavement and is too thick to walk through. */
export function postsOf(baked: Baked, height: HeightAt): Post[] {
	const { at, trees } = baked.props.arrays as Record<string, ArrayLike<number>>;
	const out: Post[] = [];
	const count = trees!.length / 3;
	for (let i = 0; i < at!.length / 3; i++) {
		const [x, z] = [at![i * 3 + 1]! / 100, at![i * 3 + 2]! / 100];
		if (i < count) {
			const tall = trees![i * 3 + 1]! / 10;
			// A lime of 20 m has a trunk of about 60 cm and carries its lowest branches at 4 m.
			out.push({ x, y: height(x, z), z, r: 0.06 + tall * 0.012, tall: Math.max(tall * 0.22, 1.5) });
			continue;
		}
		const kind = PROPS[at![i * 3]!];
		if (kind === 'lamp') out.push({ x, y: height(x, z), z, r: 0.09, tall: 5 });
		if (kind === 'signal') out.push({ x, y: height(x, z), z, r: 0.07, tall: 3.4 });
		if (kind === 'bollard') out.push({ x, y: height(x, z), z, r: 0.08, tall: 0.9 });
	}
	return out;
}

const touch = newTouch();
const carried = { x: 0, z: 0 };

export class Space {
	/** Vehicles around the mover; whoever drives them fills this before a step. */
	readonly boxes: Box[] = [];
	/** How many of `boxes` count, so the list can be used again. */
	crowded = 0;
	readonly rooms: Indoors[] = [];
	/** What the last question touched, and how hard. */
	readonly touched: Touch = newTouch();
	private readonly solids: Solids;
	private readonly roads?: Roads;

	constructor(
		readonly height: HeightAt,
		list: readonly Outline[],
		baked?: Baked
	) {
		const blocks = [...list.map(blockOf), ...lintels(list, height)];
		this.solids = new Solids(blocks, baked ? postsOf(baked, height) : []);
		if (baked) this.roads = new Roads(baked);
	}

	/** The floor of an inside at this height of the feet, or null under the open sky. */
	inside(x: number, y: number, z: number): number | null {
		let best: number | null = null;
		for (let i = 0; i < this.rooms.length; i++) {
			const floor = this.rooms[i]!.floor(x, y + STEP, z);
			if (floor !== null && (best === null || floor > best)) best = floor;
		}
		if (best === null || best > y - DEEP) return best;
		// Far below lies a station, and right under the feet the street: one stands on the street.
		const ground = this.height(x, z);
		return ground > best && ground <= y + STEP ? null : best;
	}

	/** What the feet stand on: the highest floor they can step onto, else the ground. */
	floor(x: number, y: number, z: number): number {
		const inside = this.inside(x, y, z);
		if (inside !== null) return inside;
		const ground = this.height(x, z);
		// Under the street and past the last floor: nobody is lifted through the ceiling.
		return ground > y + DEEP ? y : ground;
	}

	/** The ground a wheel rolls on: a carriageway lies a kerb lower. */
	road(x: number, y: number, z: number): number {
		return this.floor(x, y, z) - (this.under(x, y, z) ? 0 : KERB * (this.roads?.on(x, z) ?? 0));
	}

	/** Whether a place lies on a carriageway, where other vehicles drive. */
	driven(x: number, z: number): boolean {
		return (this.roads?.on(x, z) ?? 0) > 0;
	}

	/** Whether a place has a ceiling of its own: in a church, in a station. */
	under(x: number, y: number, z: number): boolean {
		return this.inside(x, y, z) !== null;
	}

	/** Whether the sky is shut off: one zoom cannot simply rise from here. */
	roofed(x: number, y: number, z: number): boolean {
		if (y < this.height(x, z) - 0.8) return true;
		if (!this.under(x, y, z)) return false;
		for (let i = 0; i < this.rooms.length; i++) {
			const room = this.rooms[i]!;
			if (room.floor(x, y + STEP, z) === null) continue;
			if (!room.ceiling || room.ceiling(x, y, z) !== null) return true;
		}
		return false;
	}

	/** Moves `out` by what the floor itself does in `dt`. */
	carry(at: Spot, dt: number): void {
		for (let i = 0; i < this.rooms.length; i++) {
			const room = this.rooms[i]!;
			if (!room.carry || room.floor(at.x, at.y + STEP, at.z) === null) continue;
			carried.x = carried.z = 0;
			room.carry(at.x, at.y, at.z, carried);
			at.x += carried.x * dt;
			at.z += carried.z * dt;
			return;
		}
	}

	/** Whether an inside says no here; it also overrules the houses it lies in. */
	private room(x: number, y: number, z: number): boolean | null {
		for (let i = 0; i < this.rooms.length; i++) {
			const free = this.rooms[i]!.free(x, y, z);
			if (free !== null) return free;
		}
		// Solid earth, wherever no station has been dug.
		return this.height(x, z) > y + DEEP ? false : null;
	}

	/** Whether a standing body of this width and height fits here. */
	free(x: number, y: number, z: number, r: number, tall: number): boolean {
		for (let i = 0; i < this.crowded; i++)
			if (boxed(this.boxes[i]!, x, y, z, r, tall, touch)) return false;
		const room = this.room(x, y, z);
		if (room !== null) return room;
		return !this.solids.stands(x, z, r, y + STEP, y + tall, touch);
	}

	/**
	 * Pushes a standing body out of everything around it; `touched` remembers the hardest push.
	 * False when there is no way out, and then the caller stays where it was.
	 */
	push(at: Spot, r: number, tall: number): boolean {
		const { touched } = this;
		touched.depth = 0;
		for (let turn = 0; turn < 8; turn++) {
			let hit = false;
			for (let i = 0; i < this.crowded && !hit; i++)
				hit = boxed(this.boxes[i]!, at.x, at.y, at.z, r, tall, touch);
			if (!hit) {
				const room = this.room(at.x, at.y, at.z);
				if (room !== null) return room;
				hit = this.solids.stands(at.x, at.z, r, at.y + STEP, at.y + tall, touch);
			}
			if (!hit) return true;
			at.x += touch.nx * (touch.depth + 1e-3);
			at.z += touch.nz * (touch.depth + 1e-3);
			if (touch.depth > touched.depth) Object.assign(touched, touch);
		}
		return false;
	}

	/** Pushes a ball out of houses, arches, trunks, vehicles and the ground. */
	pushBall(at: Spot, r: number): boolean {
		const { touched } = this;
		touched.depth = 0;
		for (let turn = 0; turn < 8; turn++) {
			if (this.room(at.x, at.y, at.z) === false) return false;
			if (!this.ball(at.x, at.y, at.z, r)) return true;
			at.x += touch.nx * (touch.depth + 1e-3);
			at.y += touch.ny * (touch.depth + 1e-3);
			at.z += touch.nz * (touch.depth + 1e-3);
			if (touch.depth > touched.depth) Object.assign(touched, touch);
		}
		return false;
	}

	/** The deepest thing a ball is in, left in `touch`. */
	private ball(x: number, y: number, z: number, r: number): boolean {
		const room = this.room(x, y, z);
		if (room === null) this.solids.holds(x, y, z, r, touch);
		else {
			touch.depth = 0;
			for (let i = 0; i < this.rooms.length; i++) {
				const top = this.rooms[i]!.ceiling?.(x, y, z) ?? Infinity;
				if (y + r > top) Object.assign(touch, { nx: 0, ny: -1, nz: 0, depth: y + r - top });
			}
		}
		const low = this.floor(x, y, z) + r - y;
		if (low > touch.depth) Object.assign(touch, { nx: 0, ny: 1, nz: 0, depth: low });
		return touch.depth > 0;
	}

	/** The nearest house, arch or trunk within `r` of a flying body, the ground left out. */
	nearest(at: Spot, r: number, out: Touch): boolean {
		return this.solids.holds(at.x, at.y, at.z, r, out);
	}

	roof(x: number, z: number, most?: number): number | null {
		return this.solids.roof(x, z, most);
	}
}

/** A standing body against a vehicle's box. */
function boxed(
	b: Box,
	x: number,
	y: number,
	z: number,
	r: number,
	tall: number,
	out: Touch
): boolean {
	const [dx, dz] = [x - b.x, z - b.z];
	if (Math.abs(dx) + Math.abs(dz) > (b.half + b.wide + r) * 1.5) return false;
	if (y > b.y + b.tall || y + tall < b.y) return false;
	const along = dx * b.fx + dz * b.fz;
	const aside = dx * b.fz - dz * b.fx;
	const [u, v] = [b.half + r - Math.abs(along), b.wide + r - Math.abs(aside)];
	if (u <= 0 || v <= 0) return false;
	const s = Math.sign(u < v ? along : aside) || 1;
	out.depth = Math.min(u, v);
	out.ny = 0;
	out.nx = u < v ? s * b.fx : s * b.fz;
	out.nz = u < v ? s * b.fz : -s * b.fx;
	return true;
}
