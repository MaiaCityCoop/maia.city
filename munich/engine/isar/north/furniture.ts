// What stands and lies along the walk: mapped benches, bins and lamps, the ones the map does not
// know, steps where a path climbs, rails where the bank falls away beside it, and in summer the
// blankets, towels and bicycles of everybody who came to stay. All of it is drawn by isar/things.
import type { Pt } from '../../../city/geo';
import { type Prop, PROPS } from '../../../city/layers';
import type { Arrays } from '../../../city/pack';
import { chance as many } from '../../people/random';
import type { Camp } from '../lawn/plan';
import { CLOTHS, fence, type Thing } from '../things';
import { willows } from './green';
import { LIES, STEP } from './grid';
import { ease, lumps } from './land';
import type { Walk } from './opened';
import { atWalk, between, HOME, SLOPE, toAngel } from './plan';
import { rootsOf, type Way } from './ways';

/** A steady number in 0..1 for a place and a question. */
const chance = (x: number, z: number, n: number): number => {
	const v =
		Math.sin(Math.round(x * 4) * 12.9898 + Math.round(z * 4) * 78.233 + n * 37.719) * 43758.5453;
	return v - Math.floor(v);
};
const RISE = 0.16;
/** Ways looked at in one go. */
const AT_ONCE = 24;

/** Asks the land whether something finds room, and remembers what stands there already. */
class Room {
	private readonly taken = new Map<number, number[]>();
	/** Where life rings hang already. */
	readonly rings: Pt[] = [];

	constructor(readonly walk: Walk) {}
	private key(x: number, z: number): number {
		return Math.floor(x / 8) * 4096 + Math.floor(z / 8);
	}
	/** Free ground of the walk, `round` metres from everything else and off the path. */
	free(x: number, z: number, round: number, aside = 0.3): boolean {
		const { land } = this.walk;
		const i = land.grid.index(Math.round(x / STEP), Math.round(z / STEP));
		if (i < 0 || !atWalk(x, z, 1) || land.read(land.grid.share, x, z) < 15) return false;
		if (land.read(land.grid.wet, x, z, 250) < 14 || land.grid.hard[i]! < 9) return false;
		if (land.toPath(x, z) < aside || toAngel(x, z) < 1) return false;
		for (const a of [-1, 0, 1])
			for (const b of [-1, 0, 1]) {
				const list = this.taken.get(this.key(x + a * 8, z + b * 8)) ?? [];
				for (let k = 0; k < list.length; k += 3)
					if (Math.hypot(list[k]! - x, list[k + 1]! - z) < list[k + 2]! + round) return false;
			}
		for (const tree of this.walk.trunks.near(x, z))
			if (Math.hypot(tree.x - x, tree.z - z) < rootsOf(tree.tall) + round) return false;
		return true;
	}
	take(x: number, z: number, round: number): void {
		const key = this.key(x, z);
		const list = this.taken.get(key);
		if (list) list.push(x, z, round);
		else this.taken.set(key, [x, z, round]);
	}
}

/** Mapped things outside the centre, where nobody else puts them up. */
function mapped(walk: Walk, { at }: Arrays, room: Room): Thing[] {
	const out: Thing[] = [];
	const kinds: Partial<Record<Prop, Thing['kind']>> = {
		bench: 'bench',
		bin: 'bin',
		lamp: 'lamp',
		info: 'sign'
	};
	for (let i = 0; i < at!.length; i += 3) {
		const kind = kinds[PROPS[at![i]!]!];
		const [x, z] = [at![i + 1]! / 100, at![i + 2]! / 100];
		if (!kind || x < 960 || !atWalk(x, z, 1)) continue;
		if (walk.land.read(walk.land.grid.share, x, z) < 12) continue;
		out.push({ kind, x, y: walk.land.at(x, z), z, turn: facing(walk, x, z) });
		room.take(x, z, kind === 'bench' ? 1.3 : 0.6);
	}
	return out;
}

/** The way a bench looks: towards the nearest path, or over the water if that is as near. */
function facing({ land }: Walk, x: number, z: number): number {
	const wet = land.read(land.grid.wet, x, z, 250) < 90;
	const of = (a: number, b: number) =>
		wet ? land.read(land.grid.wet, a, b, 250) / 10 : land.toPath(a, b);
	const [dx, dz] = [of(x + 1.5, z) - of(x - 1.5, z), of(x, z + 1.5) - of(x, z - 1.5)];
	return dx || dz ? Math.atan2(-dx, -dz) : 0;
}

type Spot = { x: number; z: number; nx: number; nz: number; along: number };
/** Places beside a path every `every` metres, on the side `side` says. */
function* beside(way: Way, every: number, off: number, first: number): Generator<Spot> {
	let rest = first;
	for (let k = 1; k < way.line.length; k++) {
		const [a, b] = [way.line[k - 1]!, way.line[k]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const [ux, uz] = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)];
		for (; rest < long; rest += every)
			for (const s of [1, -1]) {
				const [nx, nz] = [-uz * s, ux * s];
				const gap = way.half + off;
				yield {
					...{ x: a[0] + ux * rest + nx * gap, z: a[1] + uz * rest + nz * gap },
					...{ nx, nz, along: Math.atan2(-uz, ux) }
				};
			}
		rest -= long;
	}
}

/** Benches with their bins, more of them where one sees the river; lamps along the wide ways. */
function placed(walk: Walk, room: Room, ways: readonly Way[]): Thing[] {
	const { land } = walk;
	const out: Thing[] = [];
	for (const way of ways) {
		if (way.steps) continue;
		const [sx, sz] = way.line[0]!;
		for (const { x, z, nx, nz } of beside(way, 34, 0.75, 34 * chance(sx, sz, 1))) {
			const river = land.read(land.grid.wet, x, z, 250) < 220;
			if (chance(x, z, 2) > (river ? 0.5 : 0.24) || !room.free(x, z, 1.7, 0.35)) continue;
			// By the river people sit with their back to the path only if there is grass before them.
			out.push({ kind: 'bench', x, y: land.at(x, z), z, turn: Math.atan2(-nx, -nz) });
			room.take(x, z, 1.4);
			const [bx, bz] = [x + nz * 2, z - nx * 2];
			if (chance(x, z, 3) < 0.45 && room.free(bx, bz, 0.4)) {
				out.push({ kind: 'bin', x: bx, y: land.at(bx, bz), z: bz, turn: Math.atan2(-nx, -nz) });
				room.take(bx, bz, 0.5);
			}
			if (chance(x, z, 4) < 0.3) {
				const [cx, cz] = [x - nz * 2.4, z + nx * 2.4];
				const turn = Math.atan2(-nx, -nz) + 0.4 * (chance(x, z, 5) - 0.5);
				const tint = CLOTHS[Math.floor(chance(x, z, 6) * CLOTHS.length)]!;
				if (room.free(cx, cz, 0.7))
					out.push({
						kind: 'bike',
						x: cx,
						y: land.at(cx, cz),
						z: cz,
						turn,
						lean: 0.14,
						tint,
						brought: 0.15 + 0.5 * chance(x, z, 7)
					});
			}
		}
	}
	return out;
}

/** Stone steps where the map has them: one more whenever the land has risen by a hand. */
function climbs(walk: Walk, _: Room, ways: readonly Way[]): Thing[] {
	const out: Thing[] = [];
	const { land } = walk;
	for (const way of ways) {
		if (!way.steps) continue;
		const up = land.at(...way.line.at(-1)!) >= land.at(...way.line[0]!);
		const line = up ? way.line : [...way.line].reverse();
		let level = land.at(...line[0]!);
		const own: Thing[] = [];
		for (let k = 1; k < line.length; k++) {
			const [a, b] = [line[k - 1]!, line[k]!];
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
			for (let s = 0; s < long; s += 0.1) {
				const [x, z] = [a[0] + ux * s, a[1] + uz * s];
				if (land.at(x, z) < level + RISE * 0.8) continue;
				level += Math.max(RISE, land.at(x, z) - level - 0.04);
				for (const off of [-0.6, 0.6])
					own.push({
						...{ kind: 'block', x: x - uz * off, z: z + ux * off, y: level },
						...{ turn: Math.atan2(-ux, -uz), wide: 1.19 / 1.15, size: 1.15 },
						tint: [0xffffff, 0xe6ded0, 0xd8d6d2][own.length % 3]!
					});
			}
		}
		// A single stone far from the next is no stair but something to fall over.
		const next = (t: Thing) =>
			own.some((o) => o.y !== t.y && Math.hypot(o.x - t.x, o.z - t.z) < 1.7);
		out.push(...own.filter(next));
	}
	return out;
}

/** Life rings on their posts at the top of the bank, where a path comes near the water. */
function rings({ land }: Walk, room: Room, ways: readonly Way[]): Thing[] {
	const out: Thing[] = [];
	const wet = (x: number, z: number) => land.read(land.grid.wet, x, z, 250) / 10;
	for (const way of ways)
		for (const { x, z } of beside(way, 9, 0.7, 4)) {
			if (wet(x, z) > 9 || !room.free(x, z, 0.6, 0.3)) continue;
			if (room.rings.some((o) => Math.hypot(o[0] - x, o[1] - z) < 170)) continue;
			room.rings.push([x, z]);
			// The board is read from the path, so its back is to the river.
			const [dx, dz] = [wet(x + 1.5, z) - wet(x - 1.5, z), wet(x, z + 1.5) - wet(x, z - 1.5)];
			out.push({ kind: 'lifering', x, y: land.at(x, z), z, turn: Math.atan2(dx, dz) });
			room.take(x, z, 0.8);
		}
	return out;
}

/** A piece of railing follows the ground from its one end to the other. */
function along({ at }: Walk['land'], rail: Thing): Thing {
	const [dx, dz] = [Math.cos(rail.turn!), -Math.sin(rail.turn!)];
	const [a, b] = [at(rail.x - dx, rail.z - dz), at(rail.x + dx, rail.z + dz)];
	return { ...rail, y: (a + b) / 2, lean: Math.atan2(b - a, 2) };
}

/** Rails on the side where the bank falls away steeply right beside a path. */
function rails(walk: Walk, _: Room, ways: readonly Way[]): Thing[] {
	const { land } = walk;
	const out: Thing[] = [];
	for (const way of ways) {
		for (const s of [1, -1]) {
			let run: Pt[] = [];
			const close = () => {
				if (run.length > 2) out.push(...fence(run, land.at).map((t) => along(land, t)));
				run = [];
			};
			for (let k = 1; k < way.line.length; k++) {
				const [a, b] = [way.line[k - 1]!, way.line[k]!];
				const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
				const [nx, nz] = [(-(b[1] - a[1]) / long) * s, ((b[0] - a[0]) / long) * s];
				const p = (off: number): Pt => [b[0] + nx * (way.half + off), b[1] + nz * (way.half + off)];
				const falls = land.at(...p(0.2)) - land.at(...p(4.2));
				const clear = land.toPath(...p(0.3)) > 0.15 && land.read(land.grid.share, ...p(0.3)) > 13;
				if (clear && falls > (way.steps ? 1 : 1.5)) run.push(p(0.3));
				else close();
			}
			close();
		}
	}
	return out;
}

/** Where groups settle on the open lawns and the gravel: thick where the sun and the water are. */
function campsOn(walk: Walk, room: Room, from: number, to: number, out: Camp[]): void {
	const { land, wood } = walk;
	const { grid } = land;
	for (let v = from; v < to; v += 5) {
		const [, west, east] = between(HOME, v) as [number, number, number];
		for (let u = west; u < east; u += 5) {
			const luck = (n: number) => chance(u, v, n);
			const [x, z] = [u + 4 * luck(20), v + 4 * luck(21)];
			const i = grid.index(Math.round(x / STEP), Math.round(z / STEP));
			if (i < 0 || wood(x, z) > 0.12) continue;
			const wet = land.read(grid.wet, x, z, 250) / 10;
			if (grid.lies[i] === LIES.sand && willows(x, z) > -0.08) continue;
			const base = grid.lies[i] === LIES.sand ? 0.5 : 0.07 + 0.3 * ease(24, 6, wet);
			if (luck(22) > base * ease(-0.3, 0.6, lumps(x, z, 26, 51))) continue;
			const [fx, fz] = [
				land.at(x + 1, z) - land.at(x - 1, z),
				land.at(x, z + 1) - land.at(x, z - 1)
			];
			if (Math.abs(fx) + Math.abs(fz) > 0.3 || !room.free(x, z, 1.7, 1.2)) continue;
			// Everybody looks at the river, more or less.
			const water = (between(SLOPE, z)[1] ?? x) - 30;
			const heading = (x > water ? -1 : 1) * (Math.PI / 2) + (luck(23) - 0.5) * 1.6;
			const kind = luck(26) < 0.5 ? 'towels' : luck(26) < 0.87 ? 'blanket' : 'party';
			const seed = 140000 + out.length * 8;
			const rank = 0.06 + 0.9 * luck(24);
			out.push({ x, z, heading, rank, seed, kind, turn: Math.PI - heading });
			room.take(x, z, 2);
		}
	}
}

/** What each group has put down around itself. */
function brought({ land }: Walk, room: Room, camps: readonly Camp[]): Thing[] {
	const out: Thing[] = [];
	for (const { x, z, turn, rank, seed, kind } of camps) {
		const luck = (n: number) => chance(seed, x, n);
		const cloth = (n: number) => CLOTHS[Math.floor(luck(n) * CLOTHS.length)]!;
		const lay = (what: Thing['kind'], across: number, along: number, more: Partial<Thing> = {}) => {
			const px = x + Math.cos(turn) * across + Math.sin(turn) * along;
			const pz = z - Math.sin(turn) * across + Math.cos(turn) * along;
			const [lies, dry] = [
				land.read(land.grid.share, px, pz),
				land.read(land.grid.wet, px, pz, 250)
			];
			if (dry < 6 || lies < 14 || land.read(land.grid.hard, px, pz) < 5) return;
			if (what === 'bike' && !room.free(px, pz, -1.2, 0.8)) return;
			const own = { x: px, z: pz, y: land.at(px, pz), turn: turn + (more.turn ?? 0) };
			out.push({ tint: cloth(25), ...more, ...own, kind: what, brought: rank });
		};
		if (kind === 'towels') {
			lay('towel', -0.62, 0);
			if (many(seed, 212) < 0.62) lay('towel', 0.62, 0.1, { tint: cloth(27), turn: 0.1 });
		} else lay(kind, 0, 0);
		if (luck(28) < 0.7) lay('bag', 1.5, 0.7, { tint: cloth(30), turn: 1 });
		if (kind === 'party' || luck(29) < 0.2) lay('left', -1.55, 0.3, { turn: 0.6 });
		if (luck(35) < 0.07) lay('parasol', 0.2, -1.3, { tint: cloth(36) });
		if (luck(32) < 0.4) lay('bike', 2.6, 0.5, { turn: luck(33) * 6, lean: 1.42, tint: cloth(34) });
	}
	return out;
}

/** Lamps every forty metres along the wide ways, which are lit at night. */
function lit(walk: Walk, room: Room, ways: readonly Way[]): Thing[] {
	const { land } = walk;
	const out: Thing[] = [];
	for (const way of ways) {
		if (way.steps || (way.half < 1.5 && !way.tar)) continue;
		let side = 1;
		for (const { x, z, nx, nz } of beside(way, 38, 0.45, 12)) {
			side = -side;
			if (side < 0 || !room.free(x, z, 0.5, 0.2)) continue;
			out.push({ kind: 'lamp', x, y: land.at(x, z), z, turn: Math.atan2(-nx, -nz) });
			room.take(x, z, 0.5);
		}
	}
	return out;
}

export type Stuff = { things: Thing[]; camps: Camp[] };
export type Mapped = { props: { arrays: Arrays } };
/** Everything that stands and lies there, one sort after the other: a picture may be running. */
export function* furniture(walk: Walk, { props }: Mapped): Generator<void, Stuff> {
	const room = new Room(walk);
	const things: Thing[] = [];
	things.push(...mapped(walk, props.arrays, room));
	const { ways } = walk.land;
	// Lamps before benches: whoever comes first finds the better place.
	for (const sort of [lit, rings, climbs, rails, placed])
		for (let k = 0; k < ways.length; k += AT_ONCE) {
			things.push(...sort(walk, room, ways.slice(k, k + AT_ONCE)));
			yield;
		}
	const camps: Camp[] = [];
	for (let z = HOME.at(-1)![0] + 8; z < HOME[0]![0]; z += 200) {
		campsOn(walk, room, z, Math.min(z + 200, HOME[0]![0]), camps);
		yield;
	}
	things.push(...brought(walk, room, camps));
	return { things, camps };
}

const laid = new WeakMap<Walk, Stuff>();
/** The same once more for whoever asks later: things and people are two parts of the city. */
export function* stuffOf(walk: Walk, baked: Mapped): Generator<void, Stuff> {
	const stuff = laid.get(walk) ?? (yield* furniture(walk, baked));
	laid.set(walk, stuff);
	return stuff;
}
