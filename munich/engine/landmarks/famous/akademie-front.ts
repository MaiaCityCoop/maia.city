// The street side of the Alte Akademie: the long front of the Jesuits' college, ochre plaster between
// flat strips, gables over the first floor, oval lights under the eaves; and the wing of 1955 that
// comes forward to the street at its west end. Measured from its reflection in the glass opposite.
import type { Clay, V2, V3 } from '../kit/clay';
import { box, cornice, ledge, moulding } from '../kit/shapes';
import { DARK, dim, OAK, PANES, type Skin, skin } from '../kit/skins';
import { frame, type Hole, oblong, pierced, run } from './kit-neuhauser';
import { leaves, oval, pipe, plinth } from './kit-neuhauser-fit';

export const PLASTER = skin('plaster', 0xd0bd96);
export const STONE = skin('plain', 0xbaaa8d);
const STRIP = skin('plaster', 0xdccdac);
const BASE = skin('ashlar', 0xb8b09a);
const SHOP: Skin = { ...PANES, tint: [1.3, 1.05, 0.7] };
const EAVES = 17.2;
/** The ledges under the first and the second floor, and the foot of the great cornice. */
const LINE = { first: 5.5, second: 9.9, top: 15.75 };
const LEDGES: readonly [number, readonly V2[]][] = [
	[LINE.first - 0.15, ledge(0.3, 0.5)],
	[LINE.second, ledge(0.26, 0.34)],
	[LINE.top - 0.25, cornice(0.2, 0.25)],
	[LINE.top, cornice(0.85, EAVES - LINE.top + 0.05)]
];

type Row = { x: number; low: 'shop' | 'door' | 'arch' | 'window' };

/** One axis of windows, from the pavement to the last row but one. */
function axis({ x, low }: Row): Hole[] {
	const glass = { u: 1, v: 0.5, deep: 0.65, glass: SHOP };
	const foot: Record<Row['low'], Hole> = {
		shop: { x, y: 0.45, w: 1.75, h: 3.6, head: 'flat', sash: glass },
		door: { x, y: 0, w: 1.9, h: 4.05, head: 'flat', sash: { glass: OAK, deep: 0.8 } },
		arch: { x, y: 0, w: 2.2, h: 4.1, head: 'round', sash: { glass: DARK, deep: 1.6 } },
		window: { x, y: 1.4, w: 1.3, h: 2.3, head: 'flat' }
	};
	return [
		foot[low],
		{ x, y: 6.05, w: 1.28, h: 2.25, head: 'flat', sash: { v: 1.1 } },
		{ x, y: 10.35, w: 1.28, h: 2.3, head: 'flat', sash: { v: 1.1 } }
	];
}

/** What crowns a window: a board on two consoles, on the first floor with a low gable on it. */
function hood(c: Clay, o: Hole, gabled: boolean): void {
	if (!c.detail) return;
	const y = o.y + o.h + 0.28;
	const half = o.w / 2 + 0.42;
	for (const s of [-1, 1]) {
		box(c, [o.x + s * (half - 0.16), y - 0.28, 0.13], [0.2, 0.42, 0.26], STONE, 'n up');
		box(c, [o.x + s * (half - 0.16), y - 0.5, 0.07], [0.16, 0.24, 0.14], STONE, 'n up');
	}
	run(c, o.x - half, o.x + half, y + 0.12, cornice(0.34, 0.22), STONE, 0.08);
	if (!gabled) return;
	const [foot, tip, out] = [y + 0.34, y + 0.86, 0.4];
	c.flat(
		[
			[o.x - half, foot, 0.1],
			[o.x + half, foot, 0.1],
			[o.x, tip, 0.1]
		],
		STONE
	);
	for (const s of [-1, 1]) {
		const lay = (...p: V3[]) => c.flat(s < 0 ? p : p.reverse(), STONE);
		const [a, b] = [o.x + s * (half + 0.36), o.x];
		lay([a, foot, out], [b, tip - 0.02, out], [b, tip + 0.15, out], [a, foot + 0.12, out]);
		lay([a, foot + 0.12, out], [b, tip + 0.15, out], [b, tip + 0.15, 0], [a, foot + 0.12, 0]);
		lay([b, tip - 0.02, 0.1], [b, tip - 0.02, out], [a, foot, out], [a, foot, 0.1]);
	}
}

/** A side of the building: shops, two floors of tall windows, and a last row of ovals or squares. */
function face(c: Clay, w: number, rows: readonly Row[], ovals: boolean): void {
	const xs = rows.map(({ x }) => x);
	const holes = rows.flatMap(axis);
	const shops = holes.filter((o) => o.y < 5);
	const tall = holes.filter((o) => o.y > 5);
	const last = xs.map(
		(x): Hole => ({ x, y: 13.75, w: 1.2, h: 1.6, head: 'flat', sash: { v: 0.72 } })
	);
	pierced(c, oblong(0, -1.5, w, LINE.first), shops, BASE, { deep: 0.45 });
	const small = ovals ? [] : last;
	const how = { deep: 0.34, blinds: 26 };
	pierced(c, oblong(0, LINE.first, w, LINE.top), [...tall, ...small], PLASTER, how);
	if (ovals) for (const x of xs) oval(c, [x, 14.52], [0.44, 0.68], STONE);
	else for (const o of last) frame(c, o, 0.2, 0.08, STONE);
	for (const o of tall) {
		frame(c, o, 0.2, 0.08, STONE, false);
		hood(c, o, o.y < 8);
	}
	for (const o of shops) if (!o.y && o.head === 'flat') leaves(c, o, 0.8, OAK);
	// The flat strips between the axes run through both floors.
	const edges = [
		xs[0]! - (xs[1]! - xs[0]!) / 2,
		...xs.map((x, i) => (x + (xs[i + 1] ?? w + 9)) / 2)
	];
	for (const x of c.detail ? edges : [])
		if (x > 0.7 && x < w - 0.7)
			box(
				c,
				[x, LINE.first + 0.3, 0.045],
				[1, LINE.top - LINE.first - 0.3, 0.09],
				STRIP,
				'n up down'
			);
	plinth(c, w, 0.4, 0.14, dim(BASE, 0.85), shops);
	for (const [y, profile] of c.detail ? [] : LEDGES) run(c, 0, w, y, profile, STONE);
}

/** The ledges and the great cornice, each in one piece around the corners of wing and long front. */
export function ledges(c: Clay, w: number): void {
	const line: V2[] = [
		[-18.1, -18.4],
		[-18.1, 24.4],
		[0, 24.4],
		[0, 0],
		[w, 0]
	];
	for (const [y, profile] of c.detail ? LEDGES : []) moulding(c, line, y, profile, STONE, false);
}

const spread = (n: number, w: number, end: number): number[] =>
	Array.from({ length: n }, (_, i) => end + (i * (w - 2 * end)) / (n - 1));

/** Eighteen axes from the corner by the wing to the church. */
export function longFront(c: Clay, w: number): void {
	const rows = spread(18, w, 1.35).map(
		(x, i): Row => ({ x, low: i === 3 || i === 10 ? 'door' : 'shop' })
	);
	face(c, w, rows, true);
	pipe(c, 0.3, 0.4, LINE.top);
	pipe(c, w - 0.3, 0.4, LINE.top);
}

/** The wing at the west end: arcades to the street, plain windows to the square, no ovals. */
export function head(c: Clay): void {
	const sides: [V2, V2, number, Row['low']][] = [
		[[-18.1, 24.4], [0, 24.4], 6, 'arch'],
		[[0, 24.4], [0, 0], c.detail ? 8 : 4, 'window'],
		[[-18.1, -18.4], [-18.1, 24.4], c.detail ? 14 : 5, 'window']
	];
	for (const [a, b, n, low] of sides)
		c.along(a, b, 0, (l) =>
			face(
				c,
				l,
				spread(n, l, 1.6).map((x): Row => ({ x, low })),
				false
			)
		);
}
