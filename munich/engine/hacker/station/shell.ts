// The bus station north-east of the bridge. Its body, 167 m long, is on the map; what everybody
// knows it for is not: a coat of aluminium tubes that run the whole length of the house, up its
// long sides and over the roof, and end in a slanting nose towards the bridge.
import type { HeightAt } from '../../../city/height';
import { made } from '../../render/queue';
import type { Form, Stuff, V3 } from '../kit/form';
import { at } from '../plan';
import { coaches } from './coaches';

const TUBE: Stuff = { kind: 'plain', colour: 0xb4b9bb, rough: 0.32 };
const RIB: Stuff = { kind: 'plain', colour: 0x73797c, rough: 0.5 };
/** Behind the tubes: dark panes, some of them with a lamp on in the evening, floors and roof. */
const PANE: Stuff = { kind: 'glass', colour: 0x222c31, rough: 0.14 };
const LIT: Stuff = { kind: 'lamp', colour: 0x2b2a24, rough: 0.16 };
const FLOOR: Stuff = { kind: 'plain', colour: 0x8d9294, rough: 0.6 };
const FELT: Stuff = { kind: 'plain', colour: 0x6c7173, rough: 0.9 };
const PILLAR: Stuff = { kind: 'concrete', colour: 0x9b9a95, rough: 0.85 };

/** The two long sides of the house: metres along the tracks (t), and how far north (s). */
const SOUTH_SIDE = [
	[30, 149.5],
	[66, 150.3],
	[123, 151.4],
	[162, 155.7],
	[185, 158.5],
	[198, 159.6]
] as const;
const NORTH_SIDE = [
	[30, 196],
	[116, 197.1],
	[160, 196.1],
	[173, 195.6],
	[198, 194.1]
] as const;
/** Heights over the ground: where the coat begins on both sides, and the roof it goes over. */
export const COAT = { south: 4.4, north: 5.6, roof: 12, off: 1.1 } as const;

const along = (line: readonly (readonly [number, number])[], t: number): number => {
	let i = 1;
	while (i < line.length - 1 && line[i]![0] < t) i++;
	const [[t0, s0], [t1, s1]] = [line[i - 1]!, line[i]!];
	return s0 + ((s1 - s0) * (t - t0)) / (t1 - t0);
};
/** The outer sides of the coat `t` metres east of the bridge. */
export const sides = (t: number): [number, number] => [
	along(SOUTH_SIDE, t) - COAT.off,
	along(NORTH_SIDE, t) + COAT.off
];

type Spot = { share: number; high: number };
/** The line of the coat across the house, from its southern hem over the roof to the northern. */
function profile(step: number): Spot[] {
	const wide = 47;
	const top = COAT.roof + 1.2;
	const round = 3.4;
	const out: Spot[] = [];
	const put = (s: number, high: number) => out.push({ share: s / wide, high });
	for (let y: number = COAT.south; y < top - round; y += step) put(0, y);
	const turns = Math.max(Math.round((round * 1.57) / step), 2);
	for (let i = 0; i <= turns; i++) {
		const a = ((i / turns) * Math.PI) / 2;
		put(round - round * Math.cos(a), top - round + round * Math.sin(a));
	}
	for (let s = round + step; s < wide - round; s += step) put(s, top);
	for (let i = 0; i <= turns; i++) {
		const a = ((1 - i / turns) * Math.PI) / 2;
		put(wide - round + round * Math.cos(a), top - round + round * Math.sin(a));
	}
	for (let y = top - round - step; y > COAT.north; y -= step) put(wide, y);
	return out;
}

const STOPS = [44, 66, 95, 123, 143, 162, 185] as const;
const END = 199.2;
/** The nose leans out to the west the higher it is, and most on the side of the tracks. */
const nose = ({ share, high }: Spot): number => 29 - (high - COAT.south) * 0.62 - 3 * (1 - share);

/** The house's middle: every face of the dark skin looks away from it. */
const HEART: V3 = [173, 6, 110];
function outward(f: Form, a: V3, b: V3, c: V3, d: V3): void {
	const [p, q] = [
		[c[0] - a[0], c[1] - a[1], c[2] - a[2]],
		[d[0] - b[0], d[1] - b[1], d[2] - b[2]]
	] as [V3, V3];
	const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
	const away = n.reduce((sum, v, i) => sum + v * ((a[i]! + c[i]!) / 2 - HEART[i]!), 0);
	if (away > 0) f.quad(a, b, c, d);
	else f.quad(d, c, b, a);
}

type Making = Generator<void, void>;
type Lay = (p: Spot, t: number, deep?: number) => V3;
/** Metres the panes stand behind the tubes. */
const DEEP = 0.5;

/** The dark skin behind the tubes: glazed walls with their floors, a grey roof, a glazed nose. */
function* inside(f: Form, lay: Lay, fine: boolean): Making {
	const line = profile(fine ? 0.85 : 2.6);
	const bay = fine ? 3 : 24;
	const from = (p: Spot) => nose(p) + 0.45;
	for (let i = 1; i < line.length; i++) {
		if (i % 30 === 0) yield;
		const [p, q] = [line[i - 1]!, line[i]!];
		const roof = Math.min(p.high, q.high) > COAT.roof + 0.6;
		const slab = Math.abs(((p.high - COAT.south) % 3.6) - 1.8) > 1.5;
		for (let t = 27, k = 0; t < END - 0.5; t += bay, k++) {
			const u = Math.min(t + bay, END - 0.3);
			const [a, b] = [k ? t : from(p), k ? t : from(q)];
			const seed = Math.sin(k * 12.9 + Math.floor(p.high / 3.6) * 78.2 + p.share * 9) * 43758.5;
			f.of(roof ? FELT : slab ? FLOOR : seed - Math.floor(seed) > 0.55 ? LIT : PANE);
			outward(f, lay(p, a, DEEP), lay(p, u, DEEP), lay(q, u, DEEP), lay(q, b, DEEP));
		}
	}
	// The slanting face at the end of the nose, from side to side, with a post every three metres.
	const wide = fine ? 16 : 4;
	const rise = [COAT.south, 6.2, 6.5, 9.6, 9.9, COAT.roof + 0.6];
	const face = (share: number, high: number, out = 0): V3 =>
		lay({ share: 0.03 + share * 0.94, high }, nose({ share, high }) + 0.7 - out);
	for (let r = 1; r < rise.length; r++)
		for (let c = 0; c < wide; c++) {
			f.of(r % 2 ? ((c * 7 + r * 5) % 9 > 5 ? LIT : PANE) : FLOOR);
			const [u, v] = [c / wide, (c + 1) / wide];
			const [low, high] = [rise[r - 1]!, rise[r]!];
			outward(f, face(v, low), face(u, low), face(u, high), face(v, high));
		}
	if (fine) {
		f.of(RIB);
		for (let c = 0; c <= wide; c++)
			f.bar(face(c / wide, rise[0]!, 0.05), face(c / wide, rise[5]!, 0.05), [1, 0, 0], 0.09, 0.12);
	}
	// Its underside, back to the house.
	const under = (share: number, t: number): V3 =>
		lay({ share: 0.03 + share * 0.94, high: COAT.south }, t);
	f.of(FLOOR);
	outward(f, under(0, 26.7), under(1, 29.7), under(1, 34), under(0, 34));
}

/** Where the buses stand: open halls under the coat, dark behind a row of pillars. */
function halls(f: Form, lay: Lay, fine: boolean): void {
	const step = fine ? 6 : 24;
	const off = (side: number) => (side ? 1 - 0.9 / 47 : 0.9 / 47);
	const point = (side: number, high: number, t: number) => lay({ share: off(side), high }, t);
	for (const side of [0, 1]) {
		const top = side ? COAT.north : COAT.south;
		for (let t = 30; t < 198; t += step) {
			const u = Math.min(t + step, 198.4);
			f.of((t / step) % 3 < 1 ? LIT : PANE);
			outward(
				f,
				point(side, 0.1, t),
				point(side, 0.1, u),
				point(side, top, u),
				point(side, top, t)
			);
			if (fine) f.of(PILLAR).bar(point(side, 0, t), point(side, top, t), [0, 0, 1], 0.45, 0.4);
		}
	}
	const [a, b] = [0.012, 0.988];
	const end = (share: number, high: number) => lay({ share, high }, 29.85);
	f.of(PANE);
	outward(f, end(b, 0.1), end(a, 0.1), end(a, COAT.south + 0.2), end(b, COAT.south + 0.2));
	if (fine)
		for (let c = 0; c <= 8; c++) {
			const share = a + ((b - a) * c) / 8;
			f.of(PILLAR).bar(end(share, 0), end(share, COAT.south), [1, 0, 0], 0.45, 0.4);
		}
}

/** Sets the mould on the land there, and tells where a spot of the coat lies. */
function set(f: Form, land: HeightAt) {
	f.place = ([s, y, t]: V3): V3 => {
		const [x, z] = at(s, t);
		return [x, y, z];
	};
	const ground = land(...at(173, 110));
	const spot = (p: Spot, t: number): V3 => {
		const [a, b] = sides(Math.max(t, 30));
		return [a + (b - a) * p.share, ground + p.high, t];
	};
	return { ground, spot };
}
type Set = ReturnType<typeof set>;

/** Coaches stand in the open halls, but not where the small house stands before them. */
function parked(f: Form, { ground, spot }: Set): void {
	const wall = (t: number) => spot({ share: 0.02, high: 0 }, t)[0];
	coaches(f, ground, wall, { from: 78, to: 196, bay: 6 });
}

/** What stops whoever flies there: the coat as one skin instead of a hundred and fifty tubes. */
export function* coatBodies(f: Form, land: HeightAt): Making {
	yield* inside(f, set(f, land).spot, true);
	f.place = null;
}
/** And whoever walks: the open halls with their pillars and the coaches between them. */
export function hallBodies(f: Form, land: HeightAt): void {
	const here = set(f, land);
	halls(f, here.spot, true);
	parked(f, here);
	f.place = null;
}

export const shell = (f: Form, land: HeightAt, fine: boolean): void => made(raised(f, land, fine));

/** All of it, a few tubes at a time. */
export function* raised(f: Form, land: HeightAt, fine: boolean): Making {
	const here = set(f, land);
	const { spot } = here;
	const middle = COAT.roof / 2 + 2;
	yield* inside(
		f,
		(p, t, deep = 0) => {
			const [s, y, u] = spot(p, t);
			const [south, north] = [p.share < 0.09, p.share > 0.91];
			return [s + (south ? deep : north ? -deep : 0), y - (p.high > middle + 2 ? deep : 0), u];
		},
		fine
	);
	halls(f, spot, fine);
	if (fine) parked(f, here);
	yield;
	yield* coat(f, spot, fine);
	f.place = null;
}

/** The tubes with the ribs that carry them. */
function* coat(f: Form, spot: Set['spot'], fine: boolean): Making {
	// From afar fewer and thicker tubes give the same grey between light and dark.
	const step = fine ? 0.31 : 1.9;
	for (const [i, p] of profile(step).entries()) {
		if (i % 20 === 19) yield;
		const stops = [nose(p), ...STOPS, END].map((t) => spot(p, t));
		f.of(TUBE).rod(stops, fine ? 0.085 : 0.5, fine ? 5 : 4);
	}
	yield;
	const line = profile(fine ? 1.7 : 5);
	f.of(RIB);
	for (let t = 36; t < END; t += fine ? 9 : 27)
		for (let i = 1; i < line.length; i++) {
			const [a, b] = [spot(line[i - 1]!, t), spot(line[i]!, t)];
			f.bar(inward(a, line[i - 1]!), inward(b, line[i]!), [0, 0, 1], 0.12, 0.2);
		}
	// A beam closes both ends, where all tubes stop.
	for (const end of [nose, () => END])
		for (let i = 1; i < line.length; i++) {
			const [p, q] = [line[i - 1]!, line[i]!];
			f.bar(spot(p, end(p)), spot(q, end(q)), [0, 0, 1], 0.3, 0.3);
		}
}

/** The ribs stand a hand's breadth behind the tubes they carry. */
const inward = ([s, y, t]: V3, { share, high }: Spot): V3 => [
	s + (share < 0.05 ? 0.25 : share > 0.95 ? -0.25 : 0),
	y - (high > COAT.roof ? 0.25 : 0),
	t
];
