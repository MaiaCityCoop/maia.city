// The fronts of the Ruffinihaus, house by house: the cream one that turns from Sendlinger Strasse
// to Rindermarkt with four oriels and a curled gable, the ochre one with six townspeople and the
// way into the yard, and the rose one at the narrow end. Shops of shell limestone run around all
// three under one copper roof.
import type { Clay, V2, V3 } from '../kit/clay';
import { pilaster } from '../kit/classic';
import type { Opening } from '../kit/openings';
import { column, limb, lump } from '../kit/ornament';
import { box, cornice, gable, ledge, moulding } from '../kit/shapes';
import { dim, type Skin, skin } from '../kit/skins';
import { framed, patchwork } from './kit-fronts';
import { pierced, type Sash, sash } from './kit-panes';
import { casement, fresco, painted } from './ruffini-far';
import { type Pavement, shops, STONE } from './ruffini-shops';
import {
	cartouche,
	citizen,
	garland,
	monk,
	panel,
	tendril,
	TONES,
	tower,
	WHITE
} from './ruffini-stucco';

/** The three houses are not equally high: each has its own eaves, ridge and floors. */
export type House = {
	eaves: number;
	ridge: number;
	wall: Skin;
	floors: (readonly [number, number])[];
};
export const HOUSES: Record<'cream' | 'ochre' | 'rose', House> = {
	cream: {
		eaves: 17.4,
		ridge: 23.6,
		wall: skin('plaster', 0xe6dabd),
		floors: [
			[6.1, 2],
			[9.2, 1.85],
			[12.2, 1.75],
			[15, 1.55]
		]
	},
	ochre: {
		eaves: 16.3,
		ridge: 22.6,
		wall: skin('plaster', 0xd8c497),
		floors: [
			[5.95, 1.95],
			[8.95, 1.75],
			[11.7, 1.55],
			[14, 1.35]
		]
	},
	rose: {
		eaves: 15.6,
		ridge: 22.2,
		wall: skin('plaster', 0xd2b49c),
		floors: [
			[6.2, 2.1],
			[9.4, 1.9],
			[12.5, 1.6]
		]
	}
};
export const ROOFS = skin('tiles', 0x82493a);
const COPPER = skin('copper', 0x6c8577);
const CREAM = HOUSES.cream.wall;
export const WALLS = { yard: skin('plaster', 0xddd5c2) };

type Way = { from: V2; to: V2; wide: number; high: number };
const LEAF: Sash = { frame: WHITE, deep: 0.17, across: 2, up: 4, bar: 0.03, transom: 0.66 };

type Front = {
	w: number;
	house: House;
	xs: number[];
	/** Windows left out because something else is there. */
	skip: (x: number, floor: number) => boolean;
};

/** The four floors above, with frames, sills and the stucco of each house. */
function floors(c: Clay, f: Front, style: 'cream' | 'ochre' | 'rose'): void {
	const holes = f.house.floors.flatMap(([y, h], k) =>
		f.xs.filter((x) => !f.skip(x, k)).map((x) => ({ x, y, w: 1.22, h, head: 'flat' as const, k }))
	);
	const frame = style === 'cream' ? dim(TONES[0], 1.1) : WHITE;
	pierced(c, [0, 5, f.w, f.house.eaves], c.detail ? holes : [], f.house.wall);
	if (!c.detail) {
		for (const o of holes) casement(c, o, frame, style === 'cream' || o.k > 1 ? 0.15 : 0.45);
		if (style === 'cream') painted(c, f.xs, holes, f.w);
		return;
	}
	for (const o of holes) sash(c, o, WHITE, LEAF);
	holes.forEach((o, i) => {
		framed(c, [o.x - 0.61, o.y, o.x + 0.61, o.y + o.h], 0.15, frame);
		box(c, [o.x, o.y - 0.12, 0.09], [1.62, 0.12, 0.18], WHITE, 'n');
		const top = o.y + o.h;
		if (style === 'cream') {
			if (o.k > 0) panel(c, o.x, o.y - 0.97, 1.5, 0.74, i + o.k);
			else cartouche(c, o.x, top + 0.42, 0.42, TONES[i % 4]!);
		} else if (style === 'ochre') {
			if (o.k < 2) curve(c, o.x, top + 0.16, 1.75, 0.42);
			else if (o.k === 3) garland(c, o.x, o.y - 0.25, 1.4, WHITE);
		} else if (o.k < 3) {
			curve(c, o.x, top + 0.14, 1.6, 0.3);
			if (o.k) cartouche(c, o.x, o.y - 0.62, 0.5, TONES[1]);
		}
	});
}

/** A flat arched gable over a window, a real one. */
function curve(c: Clay, x: number, y: number, w: number, h: number): void {
	const n = 6;
	const top = (k: number): V2 => {
		const t = k / n;
		return [x + (t - 0.5) * w, y + Math.sin(t * Math.PI) * h + 0.12];
	};
	for (let k = 0; k < n; k++) {
		const [a, b] = [top(k), top(k + 1)];
		const up = (p: V2, z: number): V3 => [p[0], p[1], z];
		c.flat([up([a[0], y], 0.2), up([b[0], y], 0.2), up(b, 0.2), up(a, 0.2)], WHITE);
		c.flat([up(a, 0.2), up(b, 0.2), up(b, 0), up(a, 0)], WHITE);
	}
	box(c, [x, y - 0.05, 0.11], [w, 0.06, 0.22], WHITE, 'n up');
}

const BAY: V2[] = [
	[-1.6, 0],
	[-0.8, 0.95],
	[0.8, 0.95],
	[1.6, 0]
];

const EAVES = HOUSES.cream.eaves;
/** A three-sided oriel over the two upper floors, on a shell, under a copper hood. */
function oriel(c: Clay, x: number): void {
	c.at(x, 0, 0, 0, () => {
		BAY.slice(1).forEach((b, i) =>
			c.along(BAY[i]!, b, 0, (w) => {
				const holes = HOUSES.cream.floors
					.slice(2)
					.map(([y, h]): Opening => ({ x: w / 2, y, w: w * 0.66, h, head: 'flat' }));
				const seen = c.detail || i === 1 ? holes : [];
				pierced(c, [0, 11.2, w, EAVES + 0.2], seen, CREAM);
				for (const o of seen) sash(c, o, WHITE, { ...LEAF, across: i === 1 ? 2 : 1 });
				if (!c.detail) return;
				for (const o of holes)
					framed(c, [o.x - o.w / 2, o.y, o.x + o.w / 2, o.y + o.h], 0.1, WHITE);
				panel(c, w / 2, 14.1, w * 0.72, 0.62, i * 2 + 1);
				box(c, [0, 11.2, 0], [0.16, 6.2, 0.16], WHITE, 'down up');
			})
		);
		const at = (k: number, y: number, by = 1): V3 => [BAY[k]![0] * by, y, BAY[k]![1] * by];
		for (let k = 0; k < 3; k++) {
			c.flat([[0, 11.02, 0], at(k + 1, 11.2), at(k, 11.2)].reverse() as V3[], CREAM);
			c.flat([at(k, EAVES + 0.2, 1.14), at(k + 1, EAVES + 0.2, 1.14), [0, 19.6, -0.6]], COPPER);
		}
		if (!c.detail) return;
		moulding(c, BAY, 11.1, ledge(0.14, 0.28), WHITE, false);
		moulding(c, BAY, EAVES - 0.1, cornice(0.2, 0.3), WHITE, false);
		for (const u of c.detail ? [-1, 1] : [])
			box(c, [u * 0.75, 11, 0.3], [0.16, 0.2, 0.5], WHITE, 'n');
	});
}

/** The curled gable that looks towards Marienplatz, with the monk of the city's arms on top. */
function crest(c: Clay, x: number): void {
	const half: V2[] = [
		[3.7, 0],
		[3.7, 0.9],
		[3.1, 1.25],
		[2.75, 2.1],
		[2.55, 3],
		[1.9, 3.35],
		[1.65, 4.1],
		[1.25, 4.8],
		[0.65, 5.3]
	];
	const edge = [...half, [0, 5.45] as V2, ...half.map(([u, v]): V2 => [-u, v]).reverse()];
	c.at(x, EAVES, 0.02, 0, () => {
		const holes = [-1.5, 1.5].map(
			(u): Opening => ({ x: u, y: 0.55, w: 1.05, h: 1.5, head: 'round' })
		);
		patchwork(c, edge, CREAM, 0.1);
		for (const o of holes) c.at(0, 0, 0.32, 0, () => sash(c, o, WHITE, { ...LEAF, deep: 0.14 }));
		for (let i = 1; i < edge.length; i++) {
			const [[a, b], [u, v]] = [edge[i - 1]!, edge[i]!];
			c.flat(
				[
					[a, b, 0.24],
					[u, v, 0.24],
					[u, v, -0.4],
					[a, b, -0.4]
				],
				WHITE
			);
			c.flat(
				[
					[a * 0.93, b - 0.14, 0.24],
					[u * 0.93, v - 0.14, 0.24],
					[u, v, 0.24],
					[a, b, 0.24]
				],
				WHITE
			);
		}
		if (c.detail) {
			monk(c, 0, 3.45, 2);
			for (const s of [-1, 1]) lump(c, [s * 3.3, 1.35, 0], [0.32, 0.4, 0.3], WHITE, 8);
		}
		c.at(0, 0, 0, Math.PI / 2, () =>
			gable(c, [-7.5, -2.9, -0.35, 2.9], 0.6, 3.6, ROOFS, { over: 0.2 })
		);
	});
}

/** The oriel with an open loggia on it, where the rose house begins. */
function loggia(c: Clay, x: number): void {
	const [w, out, top] = [2.9, 0.95, 11.9];
	c.at(x, 0, 0, 0, () => {
		const sides: [V2, V2][] = [
			[
				[-w / 2, 0],
				[-w / 2, out]
			],
			[
				[-w / 2, out],
				[w / 2, out]
			],
			[
				[w / 2, out],
				[w / 2, 0]
			]
		];
		for (const [a, b] of sides)
			c.along(a, b, 0, (l) => {
				const xs = l > 2 ? [0.27, 0.73] : [];
				const holes = HOUSES.rose.floors
					.slice(0, 2)
					.flatMap(([y, h]) => xs.map((t): Opening => ({ x: t * l, y, w: 0.95, h, head: 'flat' })));
				pierced(c, [0, 5.2, l, top], holes, WHITE);
				for (const o of holes) sash(c, o, WHITE, LEAF);
				if (c.detail && l > 2)
					for (const [i, t] of xs.entries()) panel(c, t * l, 8.5, 1, 0.65, i + 1);
			});
		c.flat(
			[
				[-w / 2, top, out],
				[w / 2, top, out],
				[w / 2, top, 0],
				[-w / 2, top, 0]
			],
			STONE
		);
		box(c, [0, top, out - 0.1], [w, 0.85, 0.2], WHITE, 'down');
		for (const s of c.detail ? [-1, 0, 1] : [])
			column(c, [s * (w / 2 - 0.2), top + 0.85, out - 0.12], 0.12, 1.7, WHITE);
		c.flat(
			[
				[-w / 2 - 0.2, 14.6, out + 0.2],
				[w / 2 + 0.2, 14.6, out + 0.2],
				[w / 2, 15.3, 0],
				[-w / 2, 15.3, 0]
			],
			COPPER
		);
		box(c, [0, 14.45, out / 2], [w + 0.3, 0.18, out + 0.3], WHITE, 'n');
	});
}

const axes = (w: number, n: number) => Array.from({ length: n }, (_, k) => ((k + 0.5) * w) / n);

function cream(c: Clay, i: number, w: number, pave: Pavement): void {
	const xs = axes(w, i === 4 ? 4 : Math.round(w / 2.95));
	const bays = i === 5 ? [xs[1]!, xs.at(-2)!] : i === 4 ? [xs[0]!, xs[3]!] : [];
	const picture = i === 5 ? xs[4]! : -9;
	const f: Front = {
		w,
		house: HOUSES.cream,
		xs,
		skip: (x, k) => (k > 1 && bays.includes(x)) || (k < 2 && x === picture)
	};
	shops(c, w, WALLS.yard, pave);
	floors(c, f, 'cream');
	for (const x of bays) oriel(c, x);
	if (i === 4) crest(c, w / 2);
	if (!c.detail) {
		if (i === 5) fresco(c, picture, 6.1, 2.6, 5);
		return;
	}
	if (i === 5) tower(c, picture, 6.1, 2.6, 5);
	for (let k = 0; k <= xs.length; k++) {
		const x = (k * w) / xs.length;
		const t = k === 0 ? 0.35 : k === xs.length ? -0.35 : 0;
		tendril(c, x + t, 5.9, 5.2, TONES[k % 3]!);
		if (!bays.some((b) => Math.abs(b - x) < 1.9)) tendril(c, x + t, 11.8, 5, TONES[(k + 1) % 3]!);
	}
}

function ochre(c: Clay, i: number, w: number, pave: Pavement, way: Way, foot: V2): void {
	const xs = axes(w, Math.round(w / 3.15));
	const x = Math.hypot(way.from[0] - foot[0], way.from[1] - foot[1]);
	const gate: Opening = { x, y: 0, w: way.wide, h: way.high, head: 'low' };
	const f: Front = { w, house: HOUSES.ochre, xs, skip: () => false };
	shops(c, w, WALLS.yard, pave, i ? undefined : gate);
	floors(c, f, 'ochre');
	for (const at of [0.35, w - 0.35]) pilaster(c, at, 5.4, 0.7, f.house.eaves - 6, 0.14, WHITE);
	if (i || !c.detail) return;
	for (let k = 0; k + 1 < xs.length; k++) citizen(c, ((k + 1) * w) / xs.length, 6, k);
	box(c, [x, 3.75, 0.07], [0.34, 0.6, 0.16], STONE, 'n');
}

function rose(c: Clay, i: number, w: number, pave: Pavement): void {
	const xs = axes(w, Math.max(Math.round(w / 2.9), 1));
	const at = i === 6 ? xs.at(-1)! - 0.4 : -9;
	const skip = (x: number, k: number) => k < 4 && Math.abs(x - at) < 1;
	const f = { w, house: HOUSES.rose, xs, skip };
	shops(c, w, WALLS.yard, pave);
	floors(c, f, 'rose');
	if (i === 6) loggia(c, at);
	for (const p of [0.3, w - 0.3]) pilaster(c, p, 5.4, 0.6, f.house.eaves - 6, 0.14, WHITE);
}

/** All ten stretches along the streets, `street` running from west over north to east. */
export function fronts(
	c: Clay,
	street: readonly V2[],
	way: Way,
	ground: (x: number, z: number) => number
): void {
	street.forEach((b, i) => {
		const a = street[(i + 1) % street.length]!;
		c.along(a, b, 0, (w) => {
			const pave: Pavement = (x) =>
				ground(a[0] + ((b[0] - a[0]) * x) / w, a[1] + ((b[1] - a[1]) * x) / w);
			if (i === 0 || i === 9) ochre(c, i, w, pave, way, a);
			else if (i < 6) cream(c, i, w, pave);
			else rose(c, i, w, pave);
			if (c.detail && [0, 5, 8].includes(i))
				limb(c, [0.02, 5, 0.12], [0.02, 15.3, 0.12], 0.065, COPPER, 1, 6);
		});
	});
	const roof: V2[] = [
		[0, 0],
		[1.1, 0],
		[1.1, 0.2],
		[0, 0.55]
	];
	moulding(c, [...street].reverse(), 4.55, roof, COPPER);
}
