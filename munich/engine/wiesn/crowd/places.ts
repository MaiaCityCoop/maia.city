// Where the people of the fair are: streams up and down the lanes, bunches before the doors of the
// tents, queues at the booths, rows on the benches. Everyone's place is a plain function of time.
import { atOnce } from '../look/steps';
import type { HeightAt } from '../../../city/height';
import type { Loop, Ways } from '../../people/loops';
import { type Person, someone } from '../../people/crowd';
import { chance } from '../../people/random';
import { open } from '../field/plan';
import { gardens, SELLERS } from '../layout';
import type { Extra, Side } from './press';
import { backyards, shaded } from '../stalls/yards';
import { queued, waiting } from '../ride/queue';
import { strolled, strolls } from '../ride/strolls';
import { BOOTHS, MASTS, RIDES, TENTS, toCity, TURN } from '../site';

const STEP = 1.6;
/** Heading in the city of a way in the field: 0 is north, a quarter turn east. */
const heading = (da: number, db: number) => Math.atan2(da, -db) + TURN;

type Stream = {
	from: readonly [number, number];
	to: readonly [number, number];
	half: number;
	density: number;
	/** How full it is round the eye, people per metre of each file, and in how many repeats. */
	press?: { density: number; repeats: number };
};
/** The lanes people drift along, how far from the middle, and people per metre of each file. */
export const STREAMS: readonly Stream[] = [
	{
		...{ from: [0, -478], to: [0, 218], half: 10.4, density: 0.15 },
		press: { density: 0.84, repeats: 8 }
	},
	{
		...{ from: [-139, 0], to: [138, 0], half: 8.6, density: 0.13 },
		press: { density: 0.5, repeats: 4 }
	},
	{ from: [151, -408], to: [151, 218], half: 7.6, density: 0.18 },
	...[-425, -323, -221, -119, 116.5].flatMap((b): Stream[] => [
		{ from: [15, b], to: [138, b], half: 2.6, density: 0.12 },
		{ from: [-15, b], to: [-112, b], half: 2.6, density: 0.07 }
	])
];
const FILE = 1.05;

/** One file of people down one side of a lane and back up the other, `off` from its middle. */
type Ring = { loop: Loop; sides: Side[] };
function ring({ from, to, press }: Stream, off: number, n: number, ways: Ways, height: HeightAt) {
	const [da, db] = [to[0] - from[0], to[1] - from[1]];
	const long = Math.hypot(da, db);
	const [u, v] = [da / long, db / long];
	const half = Math.floor((long - 2 * off) / STEP);
	const bend = Math.max(Math.round((Math.PI * off) / STEP), 3);
	const line: [number, number][] = [];
	// All files of a lane sway together, so nobody comes too near to a neighbour.
	const sway = (t: number) => 0.32 * Math.sin(t * 0.11) + 0.18 * Math.sin(t * 0.047 + 2);
	const put = (t: number, s: number) => {
		const w = s + sway(t);
		line.push([from[0] + u * t - v * w, from[1] + v * t + u * w]);
	};
	for (let i = 0; i < half; i++) put(off + i * STEP, off);
	for (let i = 0; i < bend; i++) {
		const a = ((i + 0.5) / bend) * Math.PI;
		put(long - off + Math.sin(a) * off, Math.cos(a) * off);
	}
	for (let i = 0; i < half; i++) put(long - off - i * STEP, -off);
	for (let i = 0; i < bend; i++) {
		const a = ((i + 0.5) / bend) * Math.PI;
		put(off - Math.sin(a) * off, -Math.cos(a) * off);
	}
	const start = ways.at.length / 4;
	const at = line.map(([a, b]) => toCity(a, b));
	line.forEach((_, i) => {
		const [p, q] = [line[(i + line.length - 1) % line.length]!, line[(i + 1) % line.length]!];
		ways.at.push(at[i]![0], height(...at[i]!), at[i]![1], heading(q[0] - p[0], q[1] - p[1]));
	});
	const [xs, zs] = [at.map((p) => p[0]), at.map((p) => p[1])];
	const loop: Loop = {
		...{ start, count: line.length, step: STEP, pace: 0.72 + chance(n, 3) * 0.3 },
		...{ place: 'walk', name: `fair ${n}`, gates: [] },
		...{ minX: Math.min(...xs), maxX: Math.max(...xs) },
		...{ minZ: Math.min(...zs), maxZ: Math.max(...zs) }
	};
	ways.loops.push(loop);
	const [span, leg] = [(line.length * STEP) / (press?.repeats ?? 1), half * STEP];
	const side = (starts: number, t: number, s: number): Side => ({
		...{ loop, span, starts, long: leg },
		...{ from: [from[0] + u * t, from[1] + v * t], way: [u * s, v * s] }
	});
	return { loop, sides: [side(0, off, 1), side(leg + bend * STEP, long - off, -1)] };
}

/** Somebody who walks in a file; `at` metres along it. */
const walker = (seed: number, loop: Loop, at: number): Person =>
	someone(seed, {
		loop,
		start: at,
		side: (chance(seed, 7) - 0.5) * 0.34,
		place: 'walk',
		arms: chance(seed, 6) < 0.1 ? 'phone' : '',
		kind: chance(seed, 5) < 0.07 ? 'child' : 'adult'
	});

/** A file of a main street: one pattern again and again, a few of it always and all of it for the
 * repeat round the eye, on either side of the street. */
function pressed({ density, press }: Stream, n: number, { loop, sides }: Ring) {
	const [people, extras]: [Person[], Extra[]] = [[], []];
	const { span } = sides[0]!;
	const free = 1 / press!.density - 0.86;
	for (let at = 0, i = 0; at < span - 0.9; i++) {
		const seed = 7_300_000 + n * 4096 + i * 16;
		if (chance(seed, 10) < density / press!.density)
			for (let k = 0; k < press!.repeats; k++) people.push(walker(seed + k, loop, at + k * span));
		else
			sides.forEach((side, k) => {
				const who = walker(seed + k, loop, at);
				extras.push({ who: { ...who, rank: who.rank * 0.999 }, side, phase: at });
			});
		at += 0.86 - Math.log(1 - chance(seed, 9) * 0.97) * free;
	}
	return { people: [...people, ...extras.map((e) => e.who)], extras };
}

/** Everybody in the files: alone, or two and three abreast in step. */
function* walkers(ways: Ways, height: HeightAt, more: Extra[]): Generator<void, Person[]> {
	const out: Person[] = [];
	for (const [k, s] of STREAMS.entries()) {
		yield;
		for (let f = 0; 0.7 + f * FILE < s.half; f++) {
			const n = k * 16 + f;
			const file = ring(s, 0.7 + f * FILE, n, ways, height);
			if (s.press) {
				const { people, extras } = pressed(s, n, file);
				out.push(...people);
				more.push(...extras);
				continue;
			}
			const long = file.loop.count * file.loop.step;
			for (let i = 0, at = 0; at < long - 1.6; i++) {
				const seed = 7_000_000 + n * 4096 + i;
				out.push(walker(seed, file.loop, at));
				// Friends walk close together, then there is a gap.
				const gap = (-Math.log(1 - chance(seed, 9) * 0.97) * 1.5) / s.density;
				at += 0.95 + (chance(seed, 8) < 0.4 ? 0 : gap);
			}
		}
	}
	return out;
}

type Spot = { a: number; b: number; da: number; db: number };
const still = (seed: number, { a, b, da, db }: Spot, more: Partial<Person> = {}): Person => {
	const [x, z] = toCity(a, b);
	const talk = chance(seed, 12) < 0.55;
	return someone(seed, {
		x,
		z,
		heading: heading(da, db) + (chance(seed, 13) - 0.5) * 0.9,
		doing: talk ? 'talk' : 'stand',
		place: 'market',
		...more
	});
};

/** Bunches before the doors of the tents, thinner the further from them. */
function atTheDoors(): Person[] {
	const out: Person[] = [];
	TENTS.forEach((t, n) => {
		for (let i = 0; i < 95; i++) {
			const seed = 7_600_000 + n * 256 + i;
			const spread = chance(seed, 1) ** 1.5;
			const a = t.side * (20.9 - spread * 8.6);
			const b = t.b + (chance(seed, 2) - 0.5) * (6.4 + spread * 9);
			// Two abreast one can always walk in and out.
			if (Math.abs(b - t.b) < 0.95) continue;
			const [x, z] = toCity(a, b);
			if (out.some((p) => p.seed >> 8 === seed >> 8 && Math.hypot(p.x - x, p.z - z) < 0.62))
				continue;
			// Half of them press to the door, the others stand in rounds.
			const inward = chance(seed, 3) < 0.55;
			const turn = chance(seed, 4) * Math.PI * 2;
			out.push(
				still(
					seed,
					{ a, b, da: inward ? t.side : Math.cos(turn), db: inward ? 0 : Math.sin(turn) },
					{ rank: spread * 0.9 }
				)
			);
		}
	});
	return out;
}

/** Two or three rows before a counter, and whoever sells behind it. */
function atTheBooths(): Person[] {
	const out: Person[] = [];
	BOOTHS.forEach((s, n) => {
		const [c, d] = [Math.cos(s.turn), Math.sin(s.turn)];
		const count = 2 + Math.floor(chance(n, 21) * 6);
		for (let i = 0; i < count; i++) {
			const seed = 7_700_000 + n * 32 + i;
			const along = (chance(seed, 1) - 0.5) * (s.long - 1);
			const off = 0.85 + Math.floor(i / 3) * 0.8 + chance(seed, 2) * 0.25;
			const at = { a: s.a + c * off - d * along, b: s.b + d * off + c * along, da: -c, db: -d };
			const [x, z] = toCity(at.a, at.b);
			if (out.slice(-9).some((p) => Math.hypot(p.x - x, p.z - z) < 0.6)) continue;
			out.push(still(seed, at, { rank: chance(seed, 3) * 0.85 }));
		}
		const seed = 7_700_000 + n * 32 + 31;
		const along = (chance(seed, 1) - 0.5) * (s.long - 3);
		out.push(
			still(
				seed,
				{ a: s.a - c * 0.75 - d * along, b: s.b - d * 0.75 + c * along, da: c, db: d },
				{ rank: 0.01, seated: true, doing: 'talk' }
			)
		);
	});
	return out;
}

/** Who holds the balloons, and children who want one. */
const sellers = (): Person[] =>
	SELLERS.flatMap(([a, b], n) => {
		const seed = 7_880_000 + n * 8;
		return [
			still(
				seed,
				{ a: a + 0.35, b, da: -Math.sign(a) || 1, db: 0 },
				{ rank: 0.02, doing: 'stand' }
			),
			still(seed + 1, { a: a - 1.1, b: b + 0.5, da: 1, db: -0.4 }, { rank: 0.1, kind: 'child' }),
			still(seed + 2, { a: a - 1.4, b: b - 0.3, da: 1, db: 0.2 }, { rank: 0.1 })
		];
	});

/** Those who look on at the rides, and the files of those who wait for one. */
function atTheRides(): Person[] {
	const out: Person[] = [];
	RIDES.forEach((r, n) => {
		for (let i = 0; i < 46; i++) {
			const seed = 7_800_000 + n * 64 + i;
			const a = r.a - r.half[0] - 0.8 - chance(seed, 1) * 3.4;
			const b = r.b + (chance(seed, 2) - 0.5) * r.half[1] * 1.7;
			const [x, z] = toCity(a, b);
			if (!open(a, b, 0.4) || a < 160 || out.some((p) => Math.hypot(p.x - x, p.z - z) < 0.65))
				continue;
			if (queued(a, b) || strolled(a, b)) continue;
			out.push(still(seed, { a, b, da: 1, db: 0 }, { rank: chance(seed, 3) }));
		}
	});
	for (const { seed, a, b, da, db, rank, child } of waiting()) {
		const kind = child ? 'child' : 'adult';
		if (open(a, b, 0.25)) out.push(still(7_860_000 + seed, { a, b, da, db }, { rank, kind }));
	}
	return out;
}

/** Five on every bench, nearly all of them taken; the middle rows fill first. */
function atTheTables(): Person[] {
	const out: Person[] = [];
	const outside = gardens().tables;
	[...outside, ...shaded(backyards())].forEach((t, n) => {
		if (chance(n, 31) < (n < outside.length ? 0.12 : 0.58)) return;
		for (const side of [-1, 1])
			for (let k = 0; k < 4; k++) {
				const seed = 7_900_000 + n * 16 + k * 2 + (side > 0 ? 1 : 0);
				if (chance(seed, 32) < 0.16) continue;
				const b = t.b + (k - 1.5) * 0.52 + (chance(seed, 33) - 0.5) * 0.08;
				const [x, z] = toCity(t.a + side * 0.62, b);
				const luck = chance(seed, 34);
				const doing = luck < 0.42 ? 'dine' : luck < 0.62 ? 'rest' : 'sit';
				out.push(
					someone(seed, {
						x,
						z,
						heading: heading(-side, (chance(seed, 35) - 0.5) * 0.5),
						doing,
						place: 'table',
						seated: true,
						rank: chance(n, 36) * 0.8
					})
				);
			}
	});
	return out;
}

/** Whoever wants to look over all of it: on the lawn of the slope, on the stairs, up at her feet. */
function aboveIt(): Person[] {
	const out: Person[] = [];
	const put = (seed: number, a: number, b: number) => {
		const [x, z] = toCity(a, b);
		if (out.some((p) => Math.hypot(p.x - x, p.z - z) < 0.7)) return;
		const [da, db] = [1, (chance(seed, 4) - 0.5) * 1.2];
		out.push(still(seed, { a, b, da, db }, { rank: chance(seed, 5) }));
	};
	for (let i = 0; i < 170; i++) {
		const seed = 7_890_000 + i;
		// Friends keep together: every third one starts a new bunch.
		const bunch = 7_890_000 + Math.floor(i / 3) * 3;
		const side = chance(bunch, 1) < 0.5 ? -1 : 1;
		const near = (k: number) => (chance(seed, k) - 0.5) * 1.8;
		if (i < 110)
			put(
				seed,
				-153 - chance(bunch, 2) * 20 + near(6),
				side * (9 + chance(bunch, 3) * 62) + near(7)
			);
		else if (i < 140)
			put(seed, -152.5 - chance(seed, 2) * 26, side * (1.6 + chance(seed, 3) * 1.6));
		else put(seed, -181.5 - chance(seed, 2) * 4, side * (1 + chance(seed, 3) * 24));
	}
	return out;
}

const masts = MASTS.map((m) => toCity(...m));
/** Nobody stands in a mast. */
const clear = (p: Person): boolean =>
	p.loop !== null || masts.every(([x, z]) => Math.hypot(x - p.x, z - p.z) > 0.55);

export type Folk = { ways: Ways; people: Person[]; extras: Extra[] };
/** Gathers them, a stream at a time. */
export function* gathered(height: HeightAt): Generator<void, Folk> {
	const ways: Ways = { at: [], loops: [] };
	const extras: Extra[] = [];
	const walking = yield* walkers(ways, height, extras);
	yield;
	walking.push(...strolls(ways, height));
	yield;
	const standing: Person[] = [];
	for (const some of [atTheDoors, atTheBooths, atTheRides, sellers, aboveIt]) {
		standing.push(...some().filter(clear));
		yield;
	}
	return { ways, people: [...walking, ...standing, ...atTheTables()], extras };
}
export const everybody = (height: HeightAt): Folk => atOnce(gathered(height));
