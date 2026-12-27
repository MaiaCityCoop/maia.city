// The Bavarian State Library, 1832-1843 by Friedrich von Gärtner: 152 metres of bare brick on
// Ludwigstrasse, twenty-five windows wide, after the palaces of Florence. Seven wings around two
// courtyards; behind them the reading rooms of 1966. Metres along the front from its middle to the
// south (x), and out over the street (z).
import type { Clay, V2 } from '../kit/clay';
import { cap, cornice, ledge, moulding, prism, rectangle } from '../kit/shapes';
import { dim, PANES, type Skin, skin } from '../kit/skins';
import type { Famous } from '.';
import { type Bow, consoles, type Fill, pierced, rank, roundels } from './kit-ludwig';
import { roofs } from './staatsbibliothek-roof';
import { stair } from './staatsbibliothek-stair';

export const ROUGH = skin('rustic', 0xbfae90);
export const STONE = skin('ashlar', 0xc4b696);
export const TRIM = skin('plain', 0xcabd9f);
// Narrow bricks of ochre yellow; the picture is drawn for the larger ones of the Middle Ages.
const BRICK = { ...skin('brick', 0xcdb186), span: 1.6 };
const MOULDED = skin('plain', 0xb99c72);
const RENDER = skin('plaster', 0xd2c5ae);
const FRAME = skin('plain', 0x5b4a3a);
const GLASS = { ...PANES, tint: [0.42, 0.26, 0.1] as const };

const FRONT: [V2, V2] = [
	[366.3, -1195.7],
	[320.4, -1050.7]
];
const HALF = 76.05;
/** Foot and top of the three storeys and of the cornice. */
const [LOW, MID, HIGH, TOP] = [8.6, 16.2, 22, 24];

const LAYOUT = {
	outer: [
		[HALF, 0],
		[HALF, -18.8],
		[74.3, -18.8],
		[74.3, -59.4],
		[75.7, -59.4],
		[75.7, -78],
		[-76, -78],
		[-76, -59.4],
		[-74.6, -59.4],
		[-74.6, -18.6],
		[-HALF, -18.6],
		[-HALF, 0]
	] as V2[],
	yards: [
		[
			[9.1, -18.4],
			[54.2, -18.4],
			[54.2, -59.7],
			[9.1, -59.7]
		],
		[
			[-54.8, -18.2],
			[-9.3, -18.2],
			[-9.3, -59.6],
			[-54.8, -59.6]
		]
	] as V2[][]
};

type Look = { n: number; skip?: readonly number[] };

const RUN = (w: number): V2[] => [
	[0, 0],
	[w, 0]
];

/** A way through at `x` along a wall, lined `deep` metres into it. */
type Way = { x: number; deep: number };

/** A wall only the courtyard or the back sees: the same windows without their dress. */
function plainFace(c: Clay, w: number, n: number, wall: Skin, way?: Way): void {
	const holes: (Bow & { fill?: Fill })[] = c.detail
		? [2.5, LOW + 1.7, MID + 1.2].flatMap((y, k) =>
				rank(n, 0, w, { y, w: 2.1, h: [4.2, 4.7, 3.9][k]! })
			)
		: rank(n, 0, w, { y: 2.6, w: 2.1, h: TOP - 5.4 });
	const free = holes.filter((o) => !way || o.y > LOW || Math.abs(o.x - way.x) > 2.7);
	if (way)
		free.push({
			x: way.x,
			y: -1.5,
			w: 2.9,
			h: 5.4,
			fill: { open: true, deep: way.deep, flat: false }
		});
	pierced(c, [0, -1.5, w, TOP], free, wall, {
		...{ glass: GLASS, whole: true, floors: 3, n: 5, deep: 0.4, flat: !c.detail }
	});
	const crown = (c.detail ? cornice : ledge)(0.8, TOP - HIGH - 0.75);
	moulding(c, RUN(w), HIGH + 0.75, crown, TRIM, false);
	if (!c.detail) return;
	moulding(c, RUN(w), LOW - 0.35, ledge(0.25, 0.6), TRIM, false);
	moulding(c, RUN(w), MID - 0.25, ledge(0.2, 0.45), TRIM, false);
}

/** One wall of the main block, three storeys of round-arched windows. */
function face(c: Clay, w: number, { n, skip = [] }: Look): void {
	// Nearly two hundred windows: from afar four pieces make a round head.
	const n0 = c.detail ? 10 : 4;
	const near: Fill = { glass: GLASS, frame: FRAME, posts: 1, bars: [0.52], n: n0, deep: 0.55 };
	const low: (Bow & { fill?: Fill })[] = rank(n, 0, w, { y: 2.5, w: 2.1, h: 4.2 }).filter(
		(_, i) => !skip.includes(i)
	);
	const stones = [{ wide: 0.75, proud: 0.12, skin: ROUGH, other: dim(ROUGH, 0.88) }];
	// The middle three bays belong to the stair and its doors.
	const [a, b] = skip.length ? [w / 2 - 9.12, w / 2 + 9.12] : [w, w];
	const rough = { ...near, rings: stones };
	const left = low.filter((o) => o.x < a);
	pierced(c, [0, -1.5, a, LOW], left, ROUGH, rough);
	if (b < w) pierced(c, [b, -1.5, w, LOW], low.slice(left.length), ROUGH, rough);
	const rings = [
		{ wide: 0.28, proud: 0.1, skin: TRIM },
		{ wide: 0.34, proud: 0.05, skin: MOULDED, arch: true }
	];
	const upper = { ...near, rings, sill: 0.2, rimmed: skip.length > 0 };
	pierced(c, [0, LOW, w, MID], rank(n, 0, w, { y: LOW + 1.7, w: 2.2, h: 4.7 }), BRICK, upper);
	pierced(c, [0, MID, w, TOP], rank(n, 0, w, { y: MID + 1.2, w: 2.1, h: 3.9 }), BRICK, upper);
	bands(c, w);
}

const PLINTH: V2[] = [
	[0.25, -1.5],
	[0.25, 1.1],
	[0, 1.3]
];

function bands(c: Clay, w: number): void {
	if (c.detail) moulding(c, RUN(w), 0, PLINTH, TRIM, false);
	moulding(c, RUN(w), LOW - 0.35, (c.detail ? cornice : ledge)(0.4, 0.8), TRIM, false);
	moulding(c, RUN(w), MID - 0.25, ledge(0.28, 0.55), TRIM, false);
	moulding(c, RUN(w), HIGH + 0.75, cornice(1.05, TOP - HIGH - 0.75), TRIM, false);
	roundels(c, [0, w], HIGH - 0.35, 0.8, 0.16, 1.05, TRIM);
	consoles(c, [0, w], HIGH + 0.45, [0.32, 0.55, 0.75], 1.05, TRIM);
}

function block(c: Clay): void {
	const bays = (w: number) => Math.max(Math.round(w / 6.08), 0);
	const { outer, yards } = LAYOUT;
	outer.forEach((a, i) => {
		const b = outer[(i + 1) % outer.length]!;
		c.along(a, b, 0, (w) => {
			if (w < 4) return pierced(c, [0, -1.5, w, TOP], [], BRICK);
			const front = i === outer.length - 1;
			const n = bays(w);
			if (i > 3 && i < 7) plainFace(c, w, n, BRICK, i === 5 ? { x: 107.7, deep: 18.4 } : undefined);
			else face(c, w, { n, skip: front ? [11, 12, 13] : [] });
		});
	});
	for (const yard of yards) {
		const ring = [...yard].reverse();
		ring.forEach((a, i) => {
			const b = ring[(i + 1) % 4]!;
			// From the lane behind into the southern court, and on through the wing between the two.
			const back = a[1] < -59 && b[1] < -59 && a[0] < 0;
			const mid = Math.abs(a[0]) < 10 && Math.abs(b[0]) < 10;
			const way = back
				? { x: Math.abs(-32 - a[0]), deep: 0.05 }
				: mid
					? { x: Math.abs(-39 - a[1]), deep: a[0] < 0 ? 18.4 : 0.05 }
					: undefined;
			c.along(a, b, 0, (w) => plainFace(c, w, bays(w), RENDER, way));
		});
	}
}

/** The reading rooms of 1966 behind the old house: concrete, glass and sun blinds. */
function annexe(c: Clay): void {
	const ring: V2[] = [
		[10.4, -78],
		[53.4, -78],
		[53.4, -142.4],
		[10.4, -142.4]
	];
	const [wall, top] = [skin('plain', 0xa9a79e), 19.5];
	ring.forEach((a, i) => {
		if (!i) return;
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const n = Math.round(w / 4.4);
			if (!c.detail) {
				const strips = [0, 1, 2, 3, 4].map((k) => ({
					x: w / 2,
					y: k * 3.9 + 0.9,
					w: w - 0.4,
					h: 2.4
				}));
				pierced(c, [0, -1.5, w, top], strips, wall, { flat: true, glass: GLASS });
				return;
			}
			for (let k = 0; k < 5; k++) {
				const holes = rank(n, 0, w, {
					y: k * 3.9 + 0.9,
					w: w / n - 0.35,
					h: 2.4
				});
				const y0 = k ? k * 3.9 : -1.5;
				pierced(c, [0, y0, w, (k + 1) * 3.9], holes, wall, {
					...{ flat: true, glass: GLASS, frame: FRAME, posts: 1, deep: 0.3 }
				});
			}
			moulding(c, RUN(w), top - 0.3, ledge(0.25, 0.6), wall, false);
		});
	});
	cap(c, ring, top + 0.3, skin('plain', 0x86888a));
	const lamp = rectangle(18, 20, 29, -124);
	prism(c, lamp, top, top + 1.6, skin('plain', 0x9ea3a5), { top: skin('plain', 0xc6d0d2) });
}

export const staatsbibliothek: Famous = {
	model: {
		name: 'Staatsbibliothek',
		at: [398.2, -1111.6],
		reach: 108,
		near: 90,
		make(c, ground) {
			const y = ground(341, -1123);
			c.flood = { ground: y, reach: 30, level: 0.6 };
			c.along(...FRONT, y, () =>
				c.at(HALF, 0, 0, 0, () => {
					block(c);
					roofs(c, HALF, TOP);
					annexe(c);
					stair(c);
				})
			);
		}
	},
	patch: {
		name: 'Staatsbibliothek',
		ring: [
			[393, -1117],
			[403, -1117],
			[403, -1107],
			[393, -1107]
		],
		least: 10000
	}
};
