// A house as it is seen from a kilometre away: its outline on a grid of one metre, walls up to the
// eaves, and a roof of one of five plain shapes. The bake picks the shape, and the way its ridge runs
// or how deep its slopes are, that come closest to the real roof (bake/tiles/far.ts).
import { ShapeUtils, Vector2 } from 'three';
import type { Pt } from '../../../city/geo';

/** flat: a deck at the eaves; level: a deck half way up the roof; gable and hip: two long slopes to
 * one ridge, whose ends stand upright or lean as well; wings: a slope from every wall, those round
 * the yards too, equally steep everywhere, so that a narrow wing has the lower ridge. */
export const SHAPES = ['flat', 'level', 'gable', 'hip', 'wings'] as const;
/** Steps in half a turn of a ridge. */
export const TURN = 180;
/** Metres of one step of how deep a slope of wings is where it reaches the full height. */
export const DEEP = 0.1;
export type Shape = (typeof SHAPES)[number];

/** A piece of roof that looks one way: places as x, z and share of the roof's height; triples. */
export type Slab = { spots: [x: number, z: number, up: number][]; faces: number[]; wall: boolean };

/** Square metres of ground under a piece of roof. */
export function planOf({ spots, faces }: Pick<Slab, 'spots' | 'faces'>): number {
	let twice = 0;
	for (let i = 0; i < faces.length; i += 3) {
		const [a, b, c] = [spots[faces[i]!]!, spots[faces[i + 1]!]!, spots[faces[i + 2]!]!];
		twice += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]));
	}
	return twice / 2;
}

function laid(outer: readonly Slab['spots'][number][], holes: readonly Pt[][] = []): number[] {
	const plan = (ring: readonly (readonly number[])[]) => ring.map((p) => new Vector2(p[0], p[1]));
	const [first, ...rest] = [plan(outer), ...holes.map(plan)];
	const faces = ShapeUtils.triangulateShape(first!, rest) as number[][];
	return faces.flat();
}

type Side = { x: number; z: number; off: number; on: number };

/** Two slopes on both sides of a ridge that runs at `angle` through the middle of a ring. */
function ridged(ring: readonly Pt[], angle: number, hip: boolean): Slab[] {
	const [c, s] = [Math.cos(angle), Math.sin(angle)];
	const off = ring.map(([x, z]) => x * -s + z * c);
	const [low, high] = [Math.min(...off), Math.max(...off)];
	const middle = (low + high) / 2;
	const all: Side[] = ring.map(([x, z], i) => ({
		...{ x, z, on: x * c + z * s },
		// A corner right on the ridge belongs to one side.
		off: off[i]! - middle || 1e-6
	}));
	/** Where the ring crosses the line of the ridge, by the corner before it. */
	const cuts = new Map<number, Side>();
	all.forEach((a, i) => {
		const b = all[(i + 1) % all.length]!;
		if (a.off > 0 === b.off > 0) return;
		const t = a.off / (a.off - b.off);
		cuts.set(i, { off: 0, on: a.on + (b.on - a.on) * t, x: 0, z: 0 });
	});
	const row = [...cuts.values()].sort((a, b) => a.on - b.on);
	row.forEach((cut, k) => {
		const other = row[k % 2 ? k - 1 : k + 1] ?? cut;
		const room = Math.abs(other.on - cut.on) / 2;
		const inwards = hip ? Math.min((high - low) / 2, room) * (k % 2 ? -1 : 1) : 0;
		cut.x = (cut.on + inwards) * c - middle * s;
		cut.z = (cut.on + inwards) * s + middle * c;
	});
	const slabs: Slab[] = [];
	for (const left of [true, false]) {
		const spots: Slab['spots'] = [];
		all.forEach((a, i) => {
			if (a.off > 0 === left) spots.push([a.x, a.z, 0]);
			const cut = cuts.get(i);
			if (cut) spots.push([cut.x, cut.z, 1]);
		});
		if (spots.length > 2) slabs.push({ spots, faces: laid(spots), wall: false });
	}
	for (const [i, cut] of cuts) {
		const [a, b] = [all[i]!, all[(i + 1) % all.length]!];
		const spots: Slab['spots'] = [
			[a.x, a.z, 0],
			[b.x, b.z, 0],
			[cut.x, cut.z, 1]
		];
		slabs.push({ spots, faces: [0, 1, 2], wall: !hip });
	}
	return slabs;
}

type Wall = { x: number; z: number; far: number };

/** Every wall as a line, moved into the house by metres of its own: the way in, and how far along it
 * the line lies. A yard's walls move the other way. */
function linesOf(ring: readonly Pt[], yard: boolean, deep: (wall: number) => number): Wall[] {
	const ends = ring.map((p, i) => [p, ring[(i + 1) % ring.length]!] as const);
	const twice = ends.reduce((sum, [[x, z], [u, v]]) => sum + x * v - u * z, 0);
	const side = twice > 0 === yard ? -1 : 1;
	return ends.map(([[x, z], [u, v]], i) => {
		const long = Math.hypot(u - x, v - z) || 1;
		const inwards = { x: (-side * (v - z)) / long, z: (side * (u - x)) / long };
		return { ...inwards, far: inwards.x * x + inwards.z * z + deep(i) };
	});
}

/** Where two lines meet; if they hardly bend, the place between them nearest to `by`. */
function meet(a: Wall, b: Wall, by: Pt): Pt {
	const bend = a.x * b.z - a.z * b.x;
	const [p, q] = [a.far - a.x * by[0] - a.z * by[1], b.far - b.x * by[0] - b.z * by[1]];
	if (Math.abs(bend) < 0.2)
		return [by[0] + (a.x * p + b.x * q) / 2, by[1] + (a.z * p + b.z * q) / 2];
	return [by[0] + (p * b.z - q * a.z) / bend, by[1] + (a.x * q - b.x * p) / bend];
}

/** A ring with its walls moved in. A wall too short for that ends in a point, as on a real roof:
 * both its corners are then where the walls beside it meet. */
function moved(ring: readonly Pt[], yard: boolean, deep: (wall: number) => number): Pt[] {
	const n = ring.length;
	const lines = linesOf(ring, yard, deep);
	const gone = new Set<number>();
	const next = (i: number, by: 1 | -1) => {
		let k = i;
		while (gone.has(k)) k = (k + by + n) % n;
		return k;
	};
	const corner = (i: number): Pt => {
		const [last, to] = [next((i + n - 1) % n, -1), next(i, 1)];
		let [x, z, many] = [0, 0, 0];
		for (let k = (last + 1) % n; ; k = (k + 1) % n) {
			[x, z, many] = [x + ring[k]![0], z + ring[k]![1], many + 1];
			if (k === to) break;
		}
		return meet(lines[last]!, lines[to]!, [x / many, z / many]);
	};
	while (true) {
		const spots = ring.map((_, i) => corner(i));
		let [worst, least] = [-1, -1e-3];
		for (let i = 0; i < n; i++) {
			if (gone.has(i)) continue;
			const [[x, z], [u, v]] = [ring[i]!, ring[(i + 1) % n]!];
			const [[a, b], [c, d]] = [spots[i]!, spots[(i + 1) % n]!];
			const along = ((u - x) * (c - a) + (v - z) * (d - b)) / Math.hypot(u - x, v - z);
			if (along < least) [worst, least] = [i, along];
		}
		if (worst < 0 || gone.size >= n - 3) return spots;
		gone.add(worst);
	}
}

/** What a roof needs to know beside its outline: which way its ridge runs or how deep its slopes
 * are, in steps, and which walls a neighbour hides, counted through all rings. */
export type Lay = { turn: number; hidden: (wall: number) => boolean };

/** How much of the way to the middle a slope goes: two that met there would cross by a rounding. */
const SHY = 0.94;

/** How far every wall may lean in: half the way to whatever stands across, looking from places
 * along it. */
function roomsOf(rings: readonly Pt[][], most: number): number[] {
	const ends = rings.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as const));
	const lines = rings.flatMap((ring, k) => linesOf(ring, k > 0, () => 0));
	return ends.map(([[x, z], [u, v]], i) => {
		const { x: dx, z: dz } = lines[i]!;
		let free = (most * 2) / SHY;
		for (const t of [0.02, 0.2, 0.4, 0.6, 0.8, 0.98]) {
			const [px, pz] = [x + (u - x) * t, z + (v - z) * t];
			ends.forEach(([[a, b], [c, d]], j) => {
				const across = dx * (d - b) - dz * (c - a);
				if (j === i || Math.abs(across) < 1e-6) return;
				const on = ((a - px) * (d - b) - (b - pz) * (c - a)) / across;
				const by = ((a - px) * dz - (b - pz) * dx) / across;
				if (on > 0.05 && by >= 0 && by <= 1) free = Math.min(free, on);
			});
		}
		return (free / 2) * SHY;
	});
}

/** Every two walls of some rings that run through each other; ends that only touch do not count. */
function crossings(rings: readonly (readonly (readonly number[])[])[]): [number, number][] {
	const ends = rings.flatMap((r) => r.map((p, i) => [p, r[(i + 1) % r.length]!] as const));
	const side = (p: readonly number[], q: readonly number[], r: readonly number[]) =>
		(q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!);
	const found: [number, number][] = [];
	for (let i = 0; i < ends.length; i++)
		for (let j = i + 1; j < ends.length; j++) {
			const [[a, b], [c, d]] = [ends[i]!, ends[j]!];
			if (side(a, b, c) * side(a, b, d) >= -1e-6) continue;
			if (side(c, d, a) * side(c, d, b) < -1e-6) found.push([i, j]);
		}
	return found;
}

type Spot = Slab['spots'][number];
/** Square metres of ground under a piece that still stands upright. */
const UPRIGHT = 0.5;

/** The upper edge of the slopes, wall for wall: where it runs, and which share of the height it has. */
function deckOf(rings: readonly Pt[][], { turn, hidden }: Lay): Spot[][] {
	const most = turn * DEEP;
	const rooms = roomsOf(rings, most);
	const lay = (): Spot[][] => {
		let first = 0;
		return rings.map((ring, k) => {
			const from = first;
			const n = ring.length;
			first += n;
			const spots = moved(ring, k > 0, (i) => (hidden(from + i) ? 0 : rooms[from + i]!));
			return spots.map(([x, z], i): Spot => {
				const [a, b] = [from + ((i + n - 1) % n), from + i];
				// Beside a neighbour's wall the ridge runs on as it is.
				const up = hidden(a) ? rooms[b]! : hidden(b) ? rooms[a]! : Math.min(rooms[a]!, rooms[b]!);
				return [x, z, up / most];
			});
		});
	};
	let deck = lay();
	// Around odd corners two slopes may still meet too early: those lean in less.
	for (let round = 0; round < 6; round++) {
		const pairs = crossings(deck);
		if (!pairs.length) break;
		for (const wall of new Set(pairs.flat())) rooms[wall]! *= 0.75;
		deck = lay();
	}
	return deck;
}

function winged(rings: readonly Pt[][], lay: Lay): Slab[] {
	const deck = deckOf(rings, lay);
	let walls = 0;
	const slopes = rings.flatMap((ring, k) =>
		ring.map(([x, z], i): Slab => {
			const next = (i + 1) % ring.length;
			const [u, v] = ring[next]!;
			const spots: Spot[] = [[x, z, 0], [u, v, 0], deck[k]![next]!, deck[k]![i]!];
			const faces = [0, 1, 2, 0, 2, 3];
			// Beside a neighbour it stands, unless it was too short to and the slopes there lean over it.
			const wall = lay.hidden(walls++) && planOf({ spots, faces }) < UPRIGHT;
			return { spots, faces, wall };
		})
	);
	const [rim, ...yards] = deck;
	const top = yards.map((ring) => ring.map(([x, z]): Pt => [x, z]));
	return [...slopes, { spots: deck.flat(), faces: laid(rim!, top), wall: false }];
}

/** A deck over an outline and its yards. */
function levelled([outer, ...yards]: readonly Pt[][], up: number): Slab[] {
	const spots = [outer!, ...yards].flat().map(([x, z]): Slab['spots'][number] => [x, z, up]);
	const rim = outer!.map(([x, z]): Slab['spots'][number] => [x, z, up]);
	return [{ spots, faces: laid(rim, yards), wall: false }];
}

/** The roof over an outline and its yards. */
export function lidOver(rings: readonly Pt[][], shape: Shape, lay: Lay): Slab[] {
	if (shape === 'wings') return winged(rings, lay);
	if (shape === 'flat' || shape === 'level') return levelled(rings, shape === 'level' ? 0.5 : 0);
	return ridged(rings[0]!, (lay.turn / TURN) * Math.PI, shape === 'hip');
}
