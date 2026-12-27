// The shops at the foot of the Ruffinihaus: arches of limestone under a copper roof, a door in every
// third, and in the others a window full of things.
import type { Clay, V2 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { box } from '../kit/shapes';
import { dim, type Skin, skin } from '../kit/skins';
import { patchwork, wash } from './kit-fronts';
import { chance, glowing, passage, pierced, type Sash, sash } from './kit-panes';

import { shop } from './ruffini-far';

export const STONE = skin('ashlar', 0xb7ac96);
const WOOD = skin('plain', 0x3d3a34);
const BRASS = skin('plain', 0xa88f55);
const SHOP: Sash = { frame: WOOD, deep: 0.5, across: 2, up: 1, bar: 0.05, transom: 0.66, lived: 0 };
const DOOR: Sash = {
	frame: WOOD,
	deep: 0.85,
	across: 4,
	up: 1,
	bar: 0.09,
	transom: 0.62,
	lived: 0
};

/** How high the pavement lies at `x` along a front; it falls more than a metre to the south. */
export type Pavement = (x: number) => number;

/** The shop floor: round arches of limestone, every one down to its own bit of pavement. */
export function shops(c: Clay, w: number, wall: Skin, pave: Pavement, gate?: Opening): void {
	const from = gate ? gate.x + 2 : 0;
	const n = Math.max(Math.round((w - from) / 3.3), 1);
	const arches = Array.from({ length: n }, (_, i): Opening => {
		const x = from + ((i + 0.5) * (w - from)) / n;
		const y = pave(x) + (i % 3 === 1 ? 0.05 : 0.55);
		const wide = Math.min(((w - from) / n) * 0.8, 2.9);
		return { x, y, w: wide, h: 4 - y, head: 'round' };
	});
	pierced(c, [0, -2, w, 5], c.detail ? arches : [], STONE, gate ? [gate] : []);
	arches.forEach((o, i) => {
		if (c.detail) sash(c, o, STONE, i % 3 === 1 ? DOOR : SHOP);
		else shop(c, o, i % 3 === 1);
	});
	if (gate) passage(c, gate, -2, 12.3, wall);
	if (!c.detail) return;
	for (const [i, o] of arches.entries()) {
		box(c, [o.x, 3.86, 0.06], [0.3, 0.42, 0.12], STONE, 'n');
		if (i % 3 !== 1) {
			glowing(c, chance(c, o.x, 2) > 0.2 ? 0.75 : 0, () => goods(c, o));
			box(c, [o.x, o.y - 0.14, 0.05], [o.w + 0.24, 0.14, 0.26], STONE, 'n');
			continue;
		}
		box(c, [o.x, o.y - 0.4, -0.2], [o.w + 0.1, 0.42, 0.9], STONE, 'n down');
		box(c, [o.x, o.y, -0.86], [o.w, 0.3, 0.16], WOOD, 'n down');
		for (const s of [-0.12, 0.12])
			box(c, [o.x + s, o.y + 0.85, -0.76], [0.04, 0.6, 0.05], BRASS, 'n');
	}
}

const WARES = [0x7d5f48, 0x56646b, 0x8f8672, 0x6e3f37, 0x454b41, 0x9c8656].map((hex) =>
	skin('plain', hex)
);
const WALL = skin('plain', 0xb8a88c);
/** Outlines of things for sale: a dress on its stand, a vase, a bag, a box. */
const SHAPES: V2[][] = [
	[
		[0.1, 0],
		[0.9, 0],
		[0.64, 0.56],
		[0.82, 0.8],
		[0.58, 0.88],
		[0.55, 1],
		[0.45, 1],
		[0.42, 0.88],
		[0.18, 0.8],
		[0.36, 0.56]
	],
	[
		[0.3, 0],
		[0.7, 0],
		[0.95, 0.35],
		[0.62, 0.72],
		[0.72, 1],
		[0.28, 1],
		[0.38, 0.72],
		[0.05, 0.35]
	],
	[
		[0, 0],
		[1, 0],
		[0.9, 0.62],
		[0.66, 0.64],
		[0.6, 0.95],
		[0.4, 0.95],
		[0.34, 0.64],
		[0.1, 0.62]
	],
	[
		[0, 0],
		[1, 0],
		[1, 0.8],
		[0, 0.8]
	]
];
const LAMP = skin('plain', 0xfff0cf);
/** What stands in a shop window: a lit back wall, a table, things of all sizes on it, spotlights. */
function goods(c: Clay, o: Opening): void {
	const z = -0.482;
	const rect = (x0: number, y0: number, x1: number, y1: number, s: Skin, by = 0) =>
		wash(c, [o.x + x0 * o.w, o.y + y0, o.x + x1 * o.w, o.y + y1], s, { off: z + by });
	const at = (k: number) => chance(c, o.x, 1, k);
	const spring = o.h - o.w / 2;
	rect(-0.5, 0, 0.5, spring, dim(WALL, 0.75 + at(1) * 0.4));
	rect(-0.5, 0, 0.5, 0.35, dim(WARES[Math.floor(at(2) * 6)]!, 0.8), 0.006);
	const kind = Math.floor(at(9) * 3);
	const n = kind === 2 ? 5 : 3 + Math.floor(at(3) * 2);
	for (let i = 0; i < n; i++) {
		const worn = kind === 0 && i % 2 === 0;
		const shape = SHAPES[worn ? 0 : 1 + Math.floor(at(80 + i) * 3)]!;
		const [wide, high] = worn
			? [0.5, 1.45 + at(i) * 0.2]
			: [0.2 + at(20 + i) * 0.22, 0.24 + at(60 + i) * 0.4];
		const x = o.x + o.w * (-0.42 + ((i + 0.25 + 0.3 * at(4 + i)) * 0.84) / n);
		const y = o.y + (worn ? 0.12 : 0.35 + (i % 2) * 0.3 * at(30 + i));
		const own = WARES[Math.floor(at(40 + i) * 6)]!;
		const ring = shape.map(([u, v]): V2 => [x + u * wide, y + v * high]);
		patchwork(c, ring, own, z + 0.012 + i * 0.002);
		if (!worn)
			rect(
				(x - o.x) / o.w - 0.02,
				y - o.y - 0.05,
				(x - o.x + wide) / o.w + 0.02,
				y - o.y,
				WARES[2]!,
				0.024
			);
	}
	rect(-0.5, spring - 0.1, 0.5, spring, dim(WALL, 0.35), 0.006);
	for (let k = 0; k < 5; k++)
		rect(-0.4 + k * 0.19, spring - 0.09, -0.36 + k * 0.19, spring - 0.03, LAMP, 0.012);
}
