// Where one can be: floors under the feet, walls, arches, trunks, rooms one may enter and vehicles
// one may not walk through. Every way of moving asks this one object, so what stops a walker also
// stops a bicycle and a drone.
import type { HeightAt } from '../../city/height';
import type { Outline } from '../../city/outlines';
import type { Season } from '../../film/types';
import type { Baked } from '../parts';
import { bodiesOf } from '../solid/register';
import type { Body } from '../body';
import { Roads } from './roads';
import { newTouch, Solids, sorted, type Touch } from './solids';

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
	/** The ground where it is dug into that of the city: the gravel and the bed of a river. */
	dug?(x: number, z: number): number | null;
	/** Metres a second at which the floor itself moves: an escalator, a moving walkway. */
	carry?(x: number, y: number, z: number, out: { x: number; z: number }): void;
	/** Bodies it brings when it is built, later than the city's own; null while there are none. */
	solids?(): Pick<Solids, 'stands' | 'holds'> | null;
	/** The highest roof of its own over a place that is not above `most`. */
	roof?(x: number, z: number, most?: number): number | null;
	/** Told the season when it changes, if some of its bodies are there for a part of the year. */
	season?(now: Season): void;
	/** Told the names of all that is moulded by now, whoever made it. */
	given?(names: ReadonlySet<string>): void;
	/** Names of what is among them by now: outlines of the map that stood for it give way. */
	readonly moulded?: readonly string[];
	/** How often that list has changed, for a part in which things also go again. */
	changed?(): number;
	/** Crowns and cables, which stop only whoever flies. */
	aloft?(): Pick<Solids, 'holds'> | null;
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
	/** Whether it is on its way: then it puts whoever is before it aside, and not only onward. */
	drives?: boolean;
};

export type Spot = { x: number; y: number; z: number };

const touch = newTouch();
const other = newTouch();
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
	/** What is there for a part of the year, by its number among the solids. */
	private readonly passing: { i: number; seasons: readonly Season[] }[];
	/** Outlines that stand until something is moulded, and how many things have been so far. */
	private readonly until: { i: number; name: string; loose: number }[];
	private given = 0;
	private now?: Season;
	private readonly roads?: Roads;

	/** `bodies` are all the city has by itself (solid/register.ts); nobody has to pass any. `own` are
	 * the solids and carriageways of the same city, if they were made beforehand. */
	constructor(
		readonly height: HeightAt,
		list: readonly Outline[],
		baked?: Baked,
		bodies: readonly Body[] = bodiesOf({ height, list, baked }),
		own: { solids?: Solids; roads?: Roads | undefined } = {}
	) {
		const [blocks, posts] = sorted(bodies);
		this.solids = own.solids ?? new Solids(blocks, posts);
		this.passing = [...blocks, ...posts].flatMap(({ seasons }, i) =>
			seasons ? { i, seasons } : []
		);
		this.until = blocks.flatMap(({ until }, i) => (until ? { i, ...until } : []));
		this.season('summer');
		if (baked) this.roads = own.roads ?? new Roads(baked);
	}

	/** A part has come to the city with floors or bodies of its own, or has gone with them. */
	enter(room: Indoors): void {
		this.rooms.push(room);
		room.season?.(this.now!);
		this.given = -1;
	}
	leave(room: Indoors): void {
		const at = this.rooms.indexOf(room);
		if (at >= 0) this.rooms.splice(at, 1);
		this.given = -1;
	}

	/** Tables are taken in for the winter and the fair is there in autumn only. */
	season(now: Season): void {
		if (now === this.now) return;
		this.now = now;
		for (const room of this.rooms) room.season?.(now);
		for (const { i, seasons } of this.passing) this.solids.gone[i] = seasons.includes(now) ? 0 : 1;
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
		if (this.height(x, z) <= y + DEEP) return null;
		// Solid earth, wherever neither a station nor a river has been dug.
		for (let i = 0; i < this.rooms.length; i++) {
			const ground = this.rooms[i]!.dug?.(x, z) ?? null;
			if (ground !== null && ground <= y + DEEP) return null;
		}
		return false;
	}

	/** How high something solid of the city stands here, in half metres up to six; whoever drives by
	 * does not count. For the games (munich/modules), which are told once what is around them. */
	tall(x: number, y: number, z: number): number {
		const solid = (low: number, high: number) => this.stands(x, z, 0.05, y + low + 0.05, y + high);
		let top = solid(0, 6) ? 6 : 0;
		while (top > 0 && !solid(top - 0.5, top)) top -= 0.5;
		return top;
	}

	/** Lets the outlines go whose things are there in their own shape by now; they are back once such a
	 * thing has gone. */
	private gives(): void {
		let many = 0;
		for (let i = 0; i < this.rooms.length; i++)
			many += this.rooms[i]!.changed?.() ?? this.rooms[i]!.moulded?.length ?? 0;
		if (many === this.given) return;
		this.given = many;
		const names = new Set(this.rooms.flatMap(({ moulded }) => moulded ?? []));
		for (const { i, name, loose } of this.until) this.solids.loose[i] = names.has(name) ? loose : 0;
		for (const room of this.rooms) room.given?.(names);
	}

	/** The deepest a standing body is in: of the city's own, and of what parts brought later. */
	private stands(x: number, z: number, r: number, low: number, high: number): boolean {
		this.gives();
		this.solids.stands(x, z, r, low, high, touch);
		for (let i = 0; i < this.rooms.length; i++) {
			const more = this.rooms[i]!.solids?.();
			if (more?.stands(x, z, r, low, high, other) && other.depth > touch.depth) keep(touch, other);
		}
		return touch.depth > 0;
	}

	/** The same for something that flies. */
	private holds(x: number, y: number, z: number, r: number, out: Touch): boolean {
		this.solids.holds(x, y, z, r, out);
		for (let i = 0; i < this.rooms.length; i++) {
			const more = this.rooms[i]!.solids?.();
			if (more?.holds(x, y, z, r, other) && other.depth > out.depth) keep(out, other);
		}
		return out.depth > 0;
	}

	/** Whether a standing body of this width and height fits here. */
	free(x: number, y: number, z: number, r: number, tall: number): boolean {
		for (let i = 0; i < this.crowded; i++)
			if (boxed(this.boxes[i]!, x, y, z, r, tall, touch)) return false;
		const room = this.room(x, y, z);
		if (room !== null) return room;
		return !this.stands(x, z, r, y + STEP, y + tall);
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
				hit = this.stands(at.x, at.z, r, at.y + STEP, at.y + tall);
			}
			if (!hit) return true;
			at.x += touch.nx * (touch.depth + 1e-3);
			at.z += touch.nz * (touch.depth + 1e-3);
			if (touch.depth > touched.depth) Object.assign(touched, touch);
		}
		return false;
	}

	/**
	 * Pushes a ball out of houses, arches, trunks, vehicles and the ground. Crowns and cables give
	 * way: they push it back by `brush` metres at most, so nobody is thrown out of a tree.
	 */
	pushBall(at: Spot, r: number, brush = 0): boolean {
		const { touched } = this;
		touched.depth = 0;
		if (brush > 0 && this.hangs(at.x, at.y, at.z, r, touched)) {
			const by = Math.min(touched.depth, brush);
			at.x += touched.nx * by;
			at.y += touched.ny * by;
			at.z += touched.nz * by;
			touched.depth = by;
		}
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
		if (room === null) this.holds(x, y, z, r, touch);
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

	/** The deepest crown or cable a ball is in. */
	private hangs(x: number, y: number, z: number, r: number, out: Touch): boolean {
		for (let i = 0; i < this.rooms.length; i++) {
			const more = this.rooms[i]!.aloft?.();
			if (more?.holds(x, y, z, r, other) && other.depth > out.depth) keep(out, other);
		}
		return out.depth > 0;
	}

	/** The nearest house, arch or trunk within `r` of a flying body, the ground left out; with
	 * `flying` also the nearest crown or cable. */
	nearest(at: Spot, r: number, out: Touch, flying = false): boolean {
		const near = this.holds(at.x, at.y, at.z, r, out);
		return flying ? this.hangs(at.x, at.y, at.z, r, out) : near;
	}

	roof(x: number, z: number, most?: number): number | null {
		let top = this.solids.roof(x, z, most);
		for (let i = 0; i < this.rooms.length; i++) {
			const more = this.rooms[i]!.roof?.(x, z, most) ?? null;
			if (more !== null && (top === null || more > top)) top = more;
		}
		return top;
	}
}

function keep(to: Touch, from: Touch): void {
	to.nx = from.nx;
	to.ny = from.ny;
	to.nz = from.nz;
	to.depth = from.depth;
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
	if (b.drives && u < v && along > 0) {
		const by = (aside < 0 ? -1 : 1) * ASIDE;
		const long = Math.hypot(1, by);
		out.depth = u * long;
		out.nx = (b.fx + by * b.fz) / long;
		out.nz = (b.fz - by * b.fx) / long;
	}
	return true;
}
/** Metres to the side for every metre onward that a moving bumper pushes somebody. */
const ASIDE = 0.8;
