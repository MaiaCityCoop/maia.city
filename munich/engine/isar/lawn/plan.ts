// What stands and lies on the southern walk, and where: benches and bins along the paths, stone
// steps down to the water, rows of stone to sit on, life rings at the bridges, and what people
// bring on a warm day. Every place is asked for its ground first; nothing lies on a path, on a
// street, in the water or on a slope one would slide down.
import { chance } from '../../people/random';
import { made } from '../../render/queue';
import { LONG, onCourse, placeAt, waterFrom } from '../course';
import type { Floor } from '../floor';
import { tracksOf } from './tracks';
import { scrubAt } from '../shore/plan';
import { deckAt, lay, onDeck } from '../../riverside/decks';
import { rimAt, type Rims } from '../shore/rims';
import { kioskThing } from '../stand';
import { CLOTHS, type Thing } from '../things';
import type { Near, Way } from '../ways';

export type Site = {
	floor: Floor;
	rims: Rims;
	near: Near;
	ways: readonly Way[];
	/** Metres to the nearest trunk. */
	trunk: (x: number, z: number) => number;
};
/** Turn of a thing whose front (+z) looks along (dx, dz). */
export const facing = (dx: number, dz: number) => Math.atan2(dx, dz);

/** Ground one may lie on: soft, dry and nearly level. Null, or its slope towards +x and +z. */
export function soft(
	{ floor, near, trunk }: Site,
	x: number,
	z: number,
	room = 1.4
): number[] | null {
	const dry = floor.dry(x, z);
	if (dry !== null ? dry < 0.22 : !GREEN.has(floor.kind(x, z) ?? '')) return null;
	if (near.off(x, z) < room || trunk(x, z) < Math.min(room, 1.3)) return null;
	const [e, w] = [floor.at(x + 0.9, z), floor.at(x - 0.9, z)];
	const [s, n] = [floor.at(x, z + 0.9), floor.at(x, z - 0.9)];
	const slope = [(e - w) / 1.8, (s - n) / 1.8];
	return Math.hypot(slope[0]!, slope[1]!) > 0.3 ? null : slope;
}
const GREEN = new Set<string>(['grass', 'wood', 'sand', 'gravel']);

/** Lays a cloth on sloping ground: how it is turned over its own two axes. */
function laid(turn: number, [gx, gz]: readonly number[]): Pick<Thing, 'turn' | 'lean' | 'tip'> {
	// Its long side runs along (sin, cos) of the turn, its short one across.
	const along = gx! * Math.sin(turn) + gz! * Math.cos(turn);
	const across = gx! * Math.cos(turn) - gz! * Math.sin(turn);
	return { turn, tip: -Math.atan(along), lean: Math.atan(across) };
}

/** One group on the lawn: where, how full it must be for them to come, and how many they are. */
export type Camp = {
	x: number;
	z: number;
	/** Radians in which the river lies, as a heading: 0 north, clockwise. */
	heading: number;
	rank: number;
	seed: number;
	kind: 'towels' | 'blanket' | 'party';
	turn: number;
	/** Came down steps, without a bicycle. */
	afoot?: true;
};

/** Whether grass or gravel reaches far enough round a place for a blanket and the legs beyond it. */
const roomy = ({ floor }: Site, x: number, z: number): boolean =>
	[0, 1, 2, 3, 4, 5].every((k) => {
		const [px, pz] = [x + 1.9 * Math.cos(k * 1.047), z + 1.9 * Math.sin(k * 1.047)];
		return floor.river(px, pz) || GREEN.has(floor.kind(px, pz) ?? '');
	});

/** What is there before the people, and how many metres they keep from it. */
function* takenBy(site: Site): Generator<void, { x: number; z: number; room: number }[]> {
	const things = [...(yield* furniture(site))];
	yield;
	things.push(...seats(site), ...safety(site), kioskThing(site.floor));
	yield;
	const room = (kind: Thing['kind']) => (kind === 'tub' ? 4.5 : kind === 'kiosk' ? 9 : 2);
	const feet = tracksOf(site).flatMap(({ line }) => line);
	return [
		...things.map(({ kind, x, z }) => ({ x, z, room: room(kind) })),
		...feet.map(([x, z]) => ({ x, z, room: 1.7 }))
	];
}

/** Metres right of the middle where the right gravel is just dry; null where there is none. */
function edgeAt({ floor, rims }: Site, s: number): number | null {
	for (let v = rimAt(rims.right, s); v > 6; v -= 0.7) {
		const dry = floor.dry(...placeAt(s, v));
		if (dry !== null && dry < 0.34) return v + 1.6;
	}
	return null;
}

/** Metres down the river and left of its middle where gravel lies before the museum's island. */
const HEAD = { from: 1955, long: 80, left: 38, wide: 30 } as const;
/** Those who climb down to it from the Corneliusbrücke and lie between the willows. */
function islanders(site: Site): Camp[] {
	const out: Camp[] = [];
	for (let i = 5000; i < 5300 && out.length < 26; i++) {
		const s = HEAD.from + HEAD.long * chance(i, 201);
		const v = -HEAD.left + HEAD.wide * chance(i, 202);
		const [x, z] = placeAt(s, v);
		if (scrubAt(s, v) > 0.18 || !soft(site, x, z, 1.9)) continue;
		if (out.some((c) => Math.hypot(c.x - x, c.z - z) < 3.2)) continue;
		const heading = Math.atan2(...toWater(s, v)) + (chance(i, 205) - 0.5) * 1.2;
		const kind = chance(i, 204) < 0.72 ? 'towels' : 'blanket';
		const own = { rank: 0.14 + 0.8 * chance(i, 203), seed: 40000 + i * 8, kind } as const;
		out.push({ x, z, heading, ...own, turn: Math.PI - heading, afoot: true });
	}
	return out;
}
/** East and north of the way from a place on the island to the nearer of its two arms. */
function toWater(s: number, v: number): [east: number, north: number] {
	const [x, z] = placeAt(s, v);
	const [ox, oz] = placeAt(s, v > -20 ? v + 10 : v - 10);
	return [ox - x, z - oz];
}

/** Metres of air a bridge must leave over a blanket: less, and heads come up through its road. */
const AIR = 3;
/** Whether a bridge comes down too low over a place for people to sit there. */
function underDeck({ floor }: Site): (x: number, z: number) => boolean {
	const land = (x: number, z: number) => floor.at(x, z);
	const decks = lay(land);
	const corners = [-2, 0, 2].flatMap((a) => [-2, 0, 2].map((b) => [a, b] as const));
	return (x, z) =>
		onDeck(x, z, 3) &&
		corners.some(([a, b]) => {
			const deck = deckAt(decks, x + a, z + b);
			return deck !== null && deck.at(x + a, z + b) - land(x + a, z + b) < AIR + 0.3;
		});
}

/** How many share the lawns: most by the water, fewer up to the path, few beyond it. */
export const campsOf = (site: Site): Camp[] => made(camping(site));

/** The same a few places at a time, for a picture that is running already. */
export function* camping(site: Site): Generator<void, Camp[]> {
	const { rims } = site;
	const out: Camp[] = [];
	const taken = yield* takenBy(site);
	yield;
	const low = underDeck(site);
	yield;
	for (let i = 0; i < 2600 && out.length < 640; i++) {
		if (i % 100 === 99) yield;
		// Two in five sit near the Reichenbachbrücke, some at the other bridge, the rest anywhere.
		const drawn = chance(i, 206);
		const [round, wide] = drawn < 0.4 ? [1690, 230] : [1040, 230];
		const near_ = round + (chance(i, 207) + chance(i, 208) - 1) * wide;
		const s = drawn < 0.55 ? near_ : 30 + chance(i, 201) * 1960;
		const deep = chance(i, 202) ** 1.35;
		// One in six sits right at the water, in a row with the others who do.
		const edge = chance(i, 209) < 0.17 ? edgeAt(site, s) : null;
		const v = edge ?? rimAt(rims.right, s) - 15 + deep * 74;
		const [x, z] = placeAt(s, v);
		if (!soft(site, x, z, 1.9) || !roomy(site, x, z) || low(x, z)) continue;
		if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.room)) continue;
		if (out.some((c) => Math.hypot(c.x - x, c.z - z) < 3.6)) continue;
		// The bridges draw people; so does an open bank between the willows.
		const crowd = Math.exp(-(((s - 1690) / 260) ** 2)) + 0.7 * Math.exp(-(((s - 1010) / 200) ** 2));
		const rank = Math.min(Math.max(chance(i, 203) * (1.12 - 0.5 * crowd) + 0.04, 0.05), 0.97);
		const [wx, wz] = placeAt(s, 0);
		const what = chance(i, 204);
		const kind = what < 0.5 ? 'towels' : what < 0.84 ? 'blanket' : 'party';
		const heading = Math.atan2(wx - x, z - wz) + (chance(i, 205) - 0.5) * 1.5;
		out.push({ x, z, heading, rank, seed: 40000 + i * 8, kind, turn: Math.PI - heading });
	}
	return [...out, ...islanders(site)];
}

/** Metres pressed grass keeps a cloth, and whoever lies on it, over the earth. */
export const BLADES = 0.045;
const cloth = (seed: number, salt: number) =>
	CLOTHS[Math.floor(chance(seed, salt) * CLOTHS.length)]!;

/** Groups that get their things in one go. */
const CAMPS = 80;

/** Towels, blankets and what lies around them; bicycles in the grass beside every other group. */
function brought(site: Site, camps: readonly Camp[]): Thing[] {
	const { floor } = site;
	const out: Thing[] = [];
	for (const { x, z, turn, rank, seed, kind, afoot } of camps) {
		const lay = (what: Thing['kind'], across: number, along: number, more: Partial<Thing> = {}) => {
			const px = x + Math.cos(turn) * across + Math.sin(turn) * along;
			const pz = z - Math.sin(turn) * across + Math.cos(turn) * along;
			const slope = soft(site, px, pz, 0.3);
			if (!slope) return;
			const own = laid(turn + (more.turn ?? 0), slope);
			const y = floor.at(px, pz) + (floor.dry(px, pz) === null ? BLADES : 0);
			out.push({ ...more, ...own, kind: what, x: px, z: pz, y, brought: rank });
		};
		if (kind === 'towels') {
			lay('towel', -0.62, 0, { tint: cloth(seed, 211) });
			if (chance(seed, 212) < 0.62) lay('towel', 0.62, 0.1, { tint: cloth(seed, 213), turn: 0.1 });
		} else lay(kind, 0, 0, { tint: cloth(seed, 214) });
		if (chance(seed, 215) < 0.75) lay('bag', 1.5, 0.7, { tint: cloth(seed, 216), turn: 1 });
		if (kind === 'party' || chance(seed, 217) < 0.22) lay('left', -1.55, 0.3, { turn: 0.6 });
		if (chance(seed, 218) < 0.07) lay('parasol', 0.2, -1.3, { tint: cloth(seed, 219) });
		if (afoot || chance(seed, 220) > 0.42) continue;
		const lies = chance(seed, 221) < 0.7;
		for (let k = 0; k < (chance(seed, 222) < 0.4 ? 2 : 1); k++) {
			const [px, pz] = [x + Math.cos(turn) * (2.4 + k * 0.8), z - Math.sin(turn) * (2.4 + k * 0.8)];
			if (!soft(site, px, pz, 0.6)) continue;
			const own = turn + 0.6 + k * 0.4;
			const lean = lies ? 1.42 : 0.17;
			out.push({
				...{ kind: 'bike', x: px, z: pz, y: floor.at(px, pz) + (lies ? 0.05 : 0) },
				...{ turn: own, lean, tint: cloth(seed, 223 + k), brought: rank }
			});
		}
	}
	return out;
}

/** From here on northwards the walk is the northern part's own. */
export const SOUTH = 648;
/** Kept with its site: whoever sits down asks for the benches, and whoever lays them out. */
const benched = new WeakMap<Site, readonly Thing[]>();
/** Corners of the paths looked at in one go. */
const CORNERS = 150;
/** Benches along the two long paths, their backs to the trees, a bin at every second one. */
function* furniture(site: Site): Generator<void, readonly Thing[]> {
	const known = benched.get(site);
	if (known) return known;
	const { floor, near, ways, rims, trunk } = site;
	const out: Thing[] = [];
	let seen = 0;
	const put = (kind: Thing['kind'], x: number, z: number, turn: number, tint?: number) =>
		out.push({ kind, x, z, y: floor.at(x, z), turn, ...(tint ? { tint } : {}) });
	const free = (x: number, z: number, from: number) =>
		GREEN.has(floor.kind(x, z) ?? '') &&
		!floor.river(x, z) &&
		near.off(x, z) > from &&
		trunk(x, z) > 2 * from;
	for (const { line, half, cycle, steps } of ways) {
		if (cycle || steps) continue;
		let run = 20;
		for (let i = 1; i < line.length; i++) {
			if (++seen % CORNERS === 0) yield;
			const [a, b] = [line[i - 1]!, line[i]!];
			run += Math.hypot(b[0] - a[0], b[1] - a[1]);
			const c = onCourse(...b);
			if (!c || run < 62) continue;
			const rim = rimAt(c[1] > 0 ? rims.right : rims.left, c[0]);
			const [[wx, wz], from] = waterFrom(...b, c[0], rim);
			if (from < 2 || from > 60 || b[1] < SOUTH) continue;
			const long = Math.hypot(wx - b[0], wz - b[1]);
			const [tx, tz] = [(wx - b[0]) / long, (wz - b[1]) / long];
			// On the side away from the river, so that one looks over the path at the water.
			const [x, z] = [b[0] - tx * (half + 1.05), b[1] - tz * (half + 1.05)];
			if (!free(x, z, 0.55)) continue;
			run = 62 * (chance(i, 231) - 0.5) * 0.5;
			const turn = facing(tx, tz);
			put('bench', x, z, turn);
			const [bx, bz] = [x + tz * 1.75, z - tx * 1.75];
			if (chance(Math.round(x), Math.round(z)) < 0.6 && free(bx, bz, 0.4)) put('bin', bx, bz, turn);
		}
	}
	benched.set(site, out);
	return out;
}

/** Metres down the river where steps lead from the left path to the water. */
export const STAIRS = [290, 494, 638, 794, 1106, 1346, 1562, 1646] as const;
const STONES = [0xffffff, 0xe6ded0, 0xd8d6d2, 0xf4eedd, 0xcfc8ba] as const;
/** Depth of one tread, and the most a step may drop: as steep as the bank itself. */
const [TREAD, DROP] = [0.31, 0.185];
/** From the grass down the bank to the gravel or a hand under water, so that a swimmer finds the
 * lowest step. The treads follow the ground: where it is flat they lie side by side. */
export function stairs({ floor, rims }: Site): Thing[] {
	const out: Thing[] = [];
	for (const s of STAIRS) {
		const rim = rimAt(rims.left, s);
		let last = floor.at(...placeAt(s, -rim - 0.5)) + 0.03;
		for (let v = rim + 0.4, i = 0; v > rim - 16; v -= TREAD, i++) {
			const [x, z] = placeAt(s, -v);
			const [ox, oz] = placeAt(s, 1 - v);
			const under = [-1.1, 0, 1.1].map((d) => floor.at(...placeAt(s + d, -v)));
			const y = Math.max(Math.max(...under) + 0.04, last - DROP);
			const turn = facing(ox - x, oz - z);
			for (const side of [-0.6, 0.6]) {
				const tint = STONES[(i * 7 + (side > 0 ? 3 : 0)) % STONES.length]!;
				const [bx, bz] = placeAt(s + side, -v);
				out.push({ kind: 'block', x: bx, z: bz, y, turn, wide: 1.22, tint });
			}
			last = y;
			if ((floor.dry(x, z) ?? 9) < 0.12) break;
		}
	}
	return out;
}

/** Long steps of stone in the lawn, where a whole school class can sit and look at the river. */
export const SEATS = [
	{ from: 1018, to: 1052 },
	{ from: 1386, to: 1410 },
	{ from: 1640, to: 1672 }
] as const;
export function seats({ floor, rims }: Site): Thing[] {
	const out: Thing[] = [];
	for (const { from, to } of SEATS)
		for (let row = 0; row < 4; row++)
			for (let s = from + row * 1.6; s < to - row * 1.2; s += 1.22) {
				const v = rimAt(rims.right, s) - 0.6 - row * 1.75;
				const [x, z] = placeAt(s, v);
				const [ox, oz] = placeAt(s, v - 1);
				const [bx, bz] = placeAt(s, v + 0.3);
				const y = Math.max(floor.at(bx, bz), floor.at(x, z) + 0.12) + 0.03;
				const tint = STONES[(Math.round(s * 3) + row) % STONES.length]!;
				const turn = facing(ox - x, oz - z);
				out.push({ kind: 'block', x, z, y, turn, wide: 1.17 / 1.15, size: 1.15, tint });
			}
	return out;
}

/** Life rings where bridges and steps bring people to deep water, and tubs for what they leave. */
function safety({ floor, near, rims }: Site): Thing[] {
	const out: Thing[] = [];
	const put = (kind: Thing['kind'], s: number, side: 1 | -1, back: number) => {
		for (let more = 0; more < 8; more += 0.5) {
			const v = side * (rimAt(side > 0 ? rims.right : rims.left, s) + back + more);
			const [x, z] = placeAt(s, v);
			if (floor.river(x, z) || near.off(x, z) < 0.5) continue;
			if (!GREEN.has(floor.kind(x, z) ?? '')) continue;
			const [wx, wz] = placeAt(s, 0);
			out.push({ kind, x, z, y: floor.at(x, z), turn: facing(wx - x, wz - z) });
			return;
		}
	};
	for (const s of [250, 560, 1000, 1320, 1600, 1715]) {
		put('lifering', s + 4, 1, 1.5);
		put('lifering', s - 6, -1, 0.8);
	}
	for (const s of [215, 610, 1005, 1190, 1405, 1560, 1700, 1722]) put('tub', s, 1, 9);
	for (const s of [270, 1000, 1500, 1725]) put('sign', s, 1, 5);
	return out;
}

export const thingsOn = (site: Site, camps: readonly Camp[]): Thing[] =>
	made(furnishing(site, camps));

/** The same one kind after the other, for a picture that is running already. */
export function* furnishing(site: Site, camps: readonly Camp[]): Generator<void, Thing[]> {
	const out = [...(yield* furniture(site))];
	for (const some of [stairs, seats, safety]) {
		out.push(...some(site));
		yield;
	}
	out.push(kioskThing(site.floor));
	for (let i = 0; i < camps.length; i += CAMPS) {
		out.push(...brought(site, camps.slice(i, i + CAMPS)));
		yield;
	}
	return out.filter(({ x, z }) => {
		const c = onCourse(x, z);
		return !!c && c[0] < LONG;
	});
}
