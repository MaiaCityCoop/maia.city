// The Karlstor at the west end of Neuhauser Strasse, as it was rebuilt in 1861: two square blocks and
// a lower arch between them, all smooth pale plaster, with broad battlements before roofs of red tiles.
import type { Clay, V2, V3 } from '../kit/clay';
import { onMap, paving, type Way } from '../kit/fort';
import { type Opening, surround, wall } from '../kit/openings';
import { lump } from '../kit/ornament';
import { box, cap, cornice, ledge, moulding, prism, rectangle } from '../kit/shapes';
import { DARK, dim, skin } from '../kit/skins';
import type { Model } from './model';

const GREY = skin('plaster', 0xc6bdb2);
const TRIM = skin('plaster', 0xb9aea1);
const CARVED = skin('plain', 0xa79c8e);
const TILES = skin('tiles', 0xa4573f);

const KARL: [V2, V2] = [
	[-648.2, -191],
	[-657.4, -169.2]
];
const KARL_GATES: Opening[] = [
	{ x: 3.86, y: 0, w: 3.1, h: 5.3, head: 'point' },
	{ x: 11.83, y: 0, w: 6.8, h: 9.3, head: 'point' },
	{ x: 19.8, y: 0, w: 3.1, h: 5.3, head: 'point' }
];
export const karlWays: Way[] = KARL_GATES.map((o) => ({
	from: onMap(KARL, o.x, 0.6),
	to: onMap(KARL, o.x, -6.2),
	wide: o.w
}));

/** How high the blocks and the arch between them stand up to the battlements, and these alone. */
const [BLOCK, ARCH, MERLON] = [15.15, 11.05, 1.85];
/** Its three parts: from, to, how high. */
const PARTS = [
	[0, 7.6, BLOCK],
	[7.6, 16.1, ARCH],
	[16.1, 23.66, BLOCK]
] as const;

/** Broad merlons with a stepped cap, a drip under them, and the red roof that shows in the gaps. */
function battlements(c: Clay, w: number, y: number, n: number): void {
	const line: V2[] = [
		[0, 0],
		[w, 0]
	];
	moulding(c, line, y - 0.28, c.detail ? cornice(0.2, 0.3) : ledge(0.2, 0.3), TRIM, false);
	box(c, [w / 2, y, -0.2], [w, 0.42, 0.62], GREY);
	const each = (w + 0.62) / n;
	for (let i = 0; i < n; i++) {
		const x = (i + 0.5) * each - 0.31;
		const wide = each - 0.62;
		box(c, [x, y + 0.42, -0.2], [wide, MERLON - 0.6, 0.62], GREY);
		box(c, [x, y + MERLON - 0.18, -0.2], [wide + 0.16, 0.18, 0.78], TRIM, 'none');
		if (c.detail) box(c, [x, y + MERLON - 0.3, -0.2], [wide + 0.08, 0.12, 0.7], TRIM, 'up');
	}
}

/** A square field over a side arch with a coat of arms worn smooth by the rain. */
function arms(c: Clay, x: number, y: number): void {
	const field: Opening = { x, y, w: 1.05, h: 1.05, head: 'flat' };
	surround(c, field, 0.2, 0.1, TRIM);
	box(c, [x, y, 0.01], [1.05, 1.05, 0.04], dim(CARVED, 0.8), 'n');
	if (!c.detail) return;
	lump(c, [x, y + 0.5, 0.06], [0.3, 0.38, 0.1], CARVED, 9);
	for (const [dx, dy] of [
		[-0.36, 0.72],
		[0.36, 0.72],
		[-0.38, 0.28],
		[0.38, 0.28],
		[0, 0.94]
	] as const)
		lump(c, [x + dx, y + dy, 0.05], [0.13, 0.18, 0.07], CARVED, 7);
}

/** The label over a side arch: a ledge that steps down at both ends. */
function label(c: Clay, x0: number, x1: number): void {
	const [high, low, a, b] = [6.45, 5.25, x0 + 1.05, x1 - 1.05];
	const piece = (p: number, q: number, y: number) =>
		moulding(
			c,
			[
				[p, 0],
				[q, 0]
			],
			y,
			ledge(0.13, 0.2),
			TRIM,
			false
		);
	piece(a, b, high);
	if (!c.detail) return;
	piece(x0, a + 0.1, low);
	piece(b - 0.1, x1, low);
	for (const x of [a + 0.05, b - 0.05])
		box(c, [x, low + 0.1, 0.05], [0.13, high - low, 0.1], TRIM, 'n up down');
}

/** One long side of the gate. */
function karlFront(c: Clay, deep: number): void {
	PARTS.forEach(([x0, x1, top], i) => {
		const gate = KARL_GATES[i]!;
		const [mid, side] = [(x0 + x1) / 2, i !== 1];
		c.at(0, 0, side ? 0 : -0.35, 0, () => {
			const small = side ? [mid - 1.35, mid + 1.35] : [];
			const lights = small.map((x): Opening => ({ x, y: 13.4, w: 0.72, h: 0.95, head: 'low' }));
			const way = { through: true, deep: deep / 2 - (side ? 0 : 0.35) };
			wall(c, [x0, -1.5, x1, top], [{ ...gate, fill: way }, ...lights], GREY, {
				deep: 0.45,
				glass: DARK
			});
			// The mouth is moulded twice: a broad band, and a thin edge before it.
			surround(c, gate, side ? 0.32 : 0.45, 0.07, TRIM, false);
			if (c.detail) surround(c, gate, 0.13, 0.15, TRIM, false);
			c.at(x0, 0, 0, 0, () => battlements(c, x1 - x0, top, side ? 5 : 7));
			if (!side) return;
			for (const o of lights) surround(c, o, 0.1, 0.04, TRIM, false);
			moulding(
				c,
				[
					[x0, 0],
					[x1, 0]
				],
				12.95,
				ledge(0.13, 0.24),
				TRIM,
				false
			);
			label(c, x0, x1);
			arms(c, mid, 7.3);
		});
	});
}

/** The free sides of a block, its roof, and the red tiles behind the battlements. */
function block(c: Clay, x0: number, x1: number, deep: number): void {
	const ring = rectangle(x1 - x0, deep, (x0 + x1) / 2, -deep / 2);
	for (const i of [1, 3])
		c.along(ring[i]!, ring[(i + 1) % 4]!, 0, (d) => {
			const inner = (i === 1) === (x0 === 0);
			wall(c, [0, inner ? ARCH - 0.3 : -1.5, d, BLOCK], [], GREY);
			battlements(c, d, BLOCK, 3);
			if (inner)
				moulding(
					c,
					[
						[0, 0],
						[d, 0]
					],
					12.95,
					ledge(0.13, 0.24),
					TRIM,
					false
				);
		});
	cap(c, ring, BLOCK + 0.05, TRIM);
	tiled(c, rectangle(x1 - x0 - 1.4, deep - 1.4, (x0 + x1) / 2, -deep / 2), BLOCK + 0.1);
}

const tiled = (c: Clay, ring: V2[], y: number): void =>
	prism(c, ring, y, y + 1.55, TILES, { taper: 0.3, top: TILES });

export const karlstor: Model = {
	name: 'Karlstor',
	at: [-650, -179.5],
	reach: 13,
	make(c, ground) {
		const y = ground(-650, -179.5);
		const deep = 5.6;
		c.flood = { ground: y, reach: 22, level: 0.8 };
		c.along(...KARL, y, (w) => {
			karlFront(c, deep);
			c.at(w, 0, -deep, Math.PI, () => karlFront(c, deep));
			block(c, PARTS[0][0], PARTS[0][1], deep);
			block(c, PARTS[2][0], w, deep);
			const [a, b] = [PARTS[1][0], PARTS[1][1]];
			box(c, [(a + b) / 2, ARCH, -deep / 2], [b - a, 0.1, deep - 0.8], TRIM);
			const [z0, z1, high]: V3 = [-1.05, 1.05 - deep, ARCH + 0.12];
			for (const s of [1, -1]) {
				const lid: V3[] = [
					[a, high, s > 0 ? z0 : z1],
					[b, high, s > 0 ? z0 : z1],
					[b, high + 1.4, -deep / 2],
					[a, high + 1.4, -deep / 2]
				];
				c.flat(s > 0 ? lid : lid.reverse(), TILES);
			}
		});
		for (const o of karlWays) paving(c, ground, o.from, o.to, o.wide);
	}
};
