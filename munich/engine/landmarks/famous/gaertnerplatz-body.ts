// The long body of the Gärtnerplatztheater between its two streets: the house fronts, the higher
// roof over stage and stalls, and the plain new rooms at the back with a way through to the yard.
import type { Clay, V2 } from '../kit/clay';
import { pilaster } from '../kit/classic';
import type { Opening } from '../kit/openings';
import { box, cornice, grow, ledge } from '../kit/shapes';
import { DARK, dim, OAK } from '../kit/skins';
import {
	BACK,
	BASE,
	BEND,
	crown,
	EAST,
	FIRST,
	GLASS,
	ORDER,
	SHEET,
	TOP,
	TRIM,
	WALL,
	WEST
} from './gaertnerplatz-parts';
import { deck, tent, trim, windowed } from './kit-churches';
import { frame } from './kit-gothic';

const line = (w: number): V2[] => [
	[0, 0],
	[w, 0]
];

/** `n` bays of a street front from x0 to x1: arches below, tall windows, small ones on top. */
function bays(c: Clay, x0: number, x1: number, n: number, doors: readonly number[] = []): void {
	const bay = (x1 - x0) / n;
	const holes = (y: number, w: number, h: number, head: Opening['head']): Opening[] =>
		Array.from({ length: n }, (_, i) => ({ x: x0 + (i + 0.5) * bay, y, w, h, head }));
	const low = holes(1.5, 1.6, 3.3, 'round').map((o, i) =>
		doors.includes(i) ? { ...o, y: 0.1, w: 2.1, h: 4.6, fill: { glass: OAK, deep: 0.6 } } : o
	);
	const tall = holes(7.5, 1.55, 4.1, 'round');
	const small = holes(12.7, 1.25, 1.35, 'flat');
	windowed(c, [x0, -1.5, x1, FIRST - 0.5], low, BASE, GLASS);
	windowed(c, [x0, FIRST - 0.5, x1, TOP], [...tall, ...small], WALL, GLASS);
	for (const o of tall) {
		frame(c, o, 0.26, 0.12, TRIM);
		if (c.detail) box(c, [o.x, o.y - 0.5, 0.16], [2.3, 0.24, 0.32], TRIM, 'n');
	}
	if (!c.detail) return;
	for (const o of small) frame(c, o, 0.18, 0.08, TRIM);
}

/** A whole street side with its mouldings, and flat piers where one part of the house ends. */
export function street(c: Clay, a: V2, b: V2, parts: readonly [number, number][]): void {
	c.along(a, b, 0, (w) => {
		let x = 0;
		for (const [share, n] of parts) {
			const to = x + share * w;
			bays(c, x, to, n, n > 5 ? [2] : []);
			for (const p of c.detail ? [x + 0.55, to - 0.55] : [])
				pilaster(c, p, FIRST, 0.9, ORDER - FIRST, 0.22, TRIM);
			x = to;
		}
		trim(c, line(w), FIRST - 0.6, ledge(0.3, 0.7), TRIM, false);
		trim(c, line(w), 11.95, ledge(0.16, 0.35), TRIM, false);
		trim(c, line(w), -1.5, plinth, BASE, false);
		crown(c, 0, w);
	});
}
const plinth: V2[] = [
	[0.16, 0],
	[0.16, 2.4],
	[0, 2.5]
];

/** The rooms of 2017 behind the stage: smooth walls, wide windows, no ornament. */
function modern(c: Clay): void {
	const top = 14.5;
	for (let i = 0; i + 1 < BACK.length; i++) {
		const [a, b] = [BACK[i]!, BACK[i + 1]!];
		c.along(a, b, 0, (w) => {
			// From afar every floor is one dark band instead of a row of windows.
			const n = c.detail ? Math.max(Math.round(w / 4.4), 1) : 1;
			const [wide, high] = c.detail ? [1.9, 1.9] : [w * 0.86, 1.1];
			const holes = [4.6, 8, 11.3].flatMap((y) =>
				Array.from(
					{ length: n },
					(_, k): Opening => ({ x: ((k + 0.5) * w) / n, y, w: wide, h: high, head: 'flat' })
				)
			);
			// The way from the street at the back into the yard runs under two of these walls.
			const gate = [undefined, undefined, undefined, 23.74, undefined, 2.36][i];
			const mouth: Opening = { x: gate ?? 0, y: 0, w: 3.03, h: 2.95, head: 'flat' };
			windowed(
				c,
				[0, -1.5, w, top],
				gate === undefined ? holes : [...holes, { ...mouth, fill: { through: true, deep: 4.1 } }],
				dim(WALL, 0.96),
				{ ...GLASS, frame: DARK, bars: undefined, deep: 0.25 }
			);
			trim(c, line(w), top - 0.3, ledge(0.18, 0.35), SHEET, false);
		});
	}
}

/** Stage and stalls stand higher than the house around them, under one broad roof of sheet metal. */
function hall(c: Clay): void {
	const ring: V2[] = [
		[-13.4, -22],
		[14.6, -22],
		[33.4, -71.8],
		[-13.4, -69],
		[-26.6, -56.6]
	];
	const top = 20.6;
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % ring.length]!, 0, (w) => {
			const n = Math.max(Math.floor(w / 5), 1);
			const holes = Array.from(
				{ length: n },
				(_, k): Opening => ({ x: ((k + 0.5) * w) / n, y: 17.7, w: 1.3, h: 1.4, head: 'round' })
			);
			windowed(c, [0, TOP - 2, w, top], holes, WALL, { ...GLASS, bars: undefined });
			trim(c, line(w), top - 0.7, cornice(0.4, 0.7), TRIM, false);
		})
	);
	tent(
		c,
		grow(ring, 0.4),
		top - 0.05,
		[
			[0.8, 24, -31],
			[6, 24, -61]
		],
		SHEET
	);
	if (!c.detail) return;
	for (const [x, z] of [
		[-9, -40],
		[14, -48],
		[20, -62],
		[-8, -58]
	] as const)
		box(c, [x, 20.8, z], [1.6, 2.4, 1.6], SHEET, 'down');
}

export function body(c: Clay): void {
	const back = BACK[0]!;
	const end = BACK.at(-1)!;
	street(c, WEST, back, [
		[0.3, 5],
		[0.42, 7],
		[0.28, 5]
	]);
	street(c, end, BEND, [[1, 3]]);
	street(c, BEND, EAST, [
		[0.5, 6],
		[0.5, 5]
	]);
	modern(c);
	hall(c);
	// Flat roofs behind the eaves; the new rooms at the back lie lower.
	const yard = BACK.slice(7);
	const roof: V2[] = [EAST, [-5.4, -6.2], [5.6, -6.2], WEST, back, ...yard, BEND];
	[back, ...yard].slice(0, -1).forEach((a, i) =>
		c.along(a, yard[i]!, 0, (w) => {
			windowed(c, [0, 14.2, w, TOP], [], WALL);
			trim(c, line(w), TOP - 0.4, ledge(0.25, 0.45), TRIM, false);
		})
	);
	deck(c, roof, TOP - 0.15, SHEET);
	for (const ring of [
		[back, [39.5, -79.7], [24.4, -85.4], [0.1, -95.2], [-11.2, -82], [-10.7, -74.1]],
		[
			[-11.2, -82],
			[0.1, -95.2],
			[-24, -85.2],
			[-21.2, -78.1]
		]
	] as V2[][])
		deck(c, ring, 14.4, SHEET);
}
