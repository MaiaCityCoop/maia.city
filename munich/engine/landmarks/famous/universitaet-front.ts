// The faces the university shows to the square and to the street: nine open arches in the middle,
// flat strips between the bays, twin windows upstairs with the head of a scholar over each.
import type { Clay, V2 } from '../kit/clay';
import { box, cornice, ledge, moulding } from '../kit/shapes';
import { PANES, skin } from '../kit/skins';
import { hanging } from './kit-lamps';
import { type Fill, leaves, lisene, pierced, rank, roundels } from './kit-ludwig';
import { twin } from './kit-twin';

const WALL = skin('plaster', 0xded3b9);
const BASE = skin('ashlar', 0xd8cdb3);
const TRIM = skin('plain', 0xe2dac6);
const FRAME = skin('plain', 0x6b5a48);
// Limewash: a cool white, since the warm light of the street is all that reaches a hall.
const LIME = skin('plaster', 0xe9e8e9);
const DOOR = skin('planks', 0x9e7c58);
const GLASS = { ...PANES, tint: [0.45, 0.28, 0.11] as const };
const TWIN = { glass: GLASS, frame: FRAME, field: WALL, stone: TRIM };
const TOP = 20.5;

const line = (w: number): V2[] => [
	[0, 0],
	[w, 0]
];
const base: Fill = { glass: GLASS, frame: FRAME, posts: 1, n: 10, deep: 0.5 };

function bays(c: Clay, x0: number, x1: number, n: number): void {
	const rings = [{ wide: 0.3, proud: 0.1, skin: TRIM }];
	const low = rank(n, x0, x1, { y: 2, w: 1.5, h: 2.9 });
	const mid = rank(n, x0, x1, { y: 6.3, w: 1.5, h: 1.6 });
	const small: Fill = { ...base, rings, n: 7 };
	pierced(c, [x0, -1.5, x1, 9.6], [...low, ...mid], BASE, small);
	const high = rank(n, x0, x1, { y: 11.2, w: 2.9, h: 5.6 });
	pierced(c, [x0, 9.6, x1, TOP], high, WALL, { ...base, rings, bare: true });
	for (const o of high) twin(c, o, { ...TWIN, crown: 'head' });
	for (let i = 0; i <= n; i++)
		lisene(c, x0 + ((x1 - x0) * i) / n, [0, TOP - 1.4], [0.8, 0.2], TRIM);
}

const PLINTH: V2[] = [
	[0.2, -1.5],
	[0.2, 0.9],
	[0, 1.1]
];
/** The base of the wall from x0 to x1. */
const plinth = (c: Clay, x0: number, x1: number) =>
	moulding(
		c,
		[
			[x0, 0],
			[x1, 0]
		],
		0,
		PLINTH,
		TRIM,
		false
	);

/** What runs along a whole front: the base unless there are doors in it, the ledges, the frieze. */
function dressed(c: Clay, w: number, base = true): void {
	if (base) plinth(c, 0, w);
	moulding(c, line(w), 9.4, ledge(0.32, 0.6), TRIM, false);
	roundels(c, [0, w], TOP - 1.9, 0.9, 0.24, 0.9, TRIM);
	moulding(c, line(w), TOP - 1, (c.detail ? cornice : ledge)(0.85, 1), TRIM, false);
}

/** The back of the square: eight bays, the nine arches of the hall, eight bays. */
export function court(c: Clay, w: number): void {
	const [a, b] = [w / 2 - 22.5, w / 2 + 22.5];
	bays(c, 0, a, 8);
	bays(c, b, w, 8);
	const arches = rank(9, a, b, { y: 0, w: 3.7, h: 7.8 });
	const rings = [{ wide: 0.45, proud: 0.14, skin: TRIM }];
	pierced(c, [a, -1.5, b, 9.6], arches, BASE, { ...base, rings, open: true, deep: 1.1, n: 14 });
	const over = rank(9, a, b, { y: 11, w: 3.4, h: 6.6 });
	pierced(c, [a, 9.6, b, TOP], over, WALL, { ...base, rings, bare: true });
	for (const o of over) twin(c, o, { ...TWIN, crown: 'rosette' });
	// The hall behind the arches, with its doors.
	const doors = rank(9, a, b, { y: 0.1, w: 2.4, h: 5 });
	c.at(0, 0, -5, 0, () => {
		pierced(c, [a, -1.5, b, 9.6], doors, LIME, { glass: DOOR });
		for (const o of doors) {
			leaves(c, o, -0.4, DOOR, GLASS);
			hanging(c, [o.x, 5.9, 2.4], 9.5, 1.3);
		}
	});
	for (const [p, q] of [
		[
			[a, 0],
			[a, -5]
		],
		[
			[b, -5],
			[b, 0]
		]
	] as [V2, V2][])
		c.along(p, q, 0, (d) => pierced(c, [0, 0, d, 9.6], [], LIME));
	c.flat(
		[
			[a, 9.5, -5],
			[b, 9.5, -5],
			[b, 9.5, 0],
			[a, 9.5, 0]
		],
		LIME
	);
	c.flat(
		[
			[a, 0.05, 0],
			[b, 0.05, 0],
			[b, 0.05, -5],
			[a, 0.05, -5]
		],
		TRIM
	);
	plinth(c, 0, a);
	plinth(c, b, w);
	// Between the arches only the piers have one, and there is one low step up into the hall.
	const pier = (b - a) / 9;
	for (let i = 0; i <= 9 && c.detail; i++)
		box(c, [a + i * pier, -1.5, 0.12], [i % 9 ? pier - 4.1 : 0.5, 2.5, 0.24], TRIM, 'n down');
	if (c.detail) box(c, [w / 2, -1.5, 0.3], [b - a, 1.55, 0.6], TRIM, 'n down');
	dressed(c, w, false);
}

export function side(c: Clay, w: number): void {
	bays(c, 0, w, 8);
	dressed(c, w);
}

export function end(c: Clay, w: number): void {
	bays(c, 0, w, 3);
	dressed(c, w);
}
