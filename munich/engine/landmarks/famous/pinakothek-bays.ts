// One bay of the Alte Pinakothek at a time: Klenze's brick with its stone frames and half columns,
// and the plain brick with which Doellgast closed the hole a bomb had torn, frameless and rougher.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Opening, sheet, surround, wall } from '../kit/openings';
import { box, lathe, moulding } from '../kit/shapes';
import { dim, OAK, PANES, skin } from '../kit/skins';
import { beam } from './kit-frieze';
import { clearPanes } from './kit-joints';
import { lying } from './kit-temple';

export const BRICK = skin('brick', 0xbb9a74);
export const MENDED = skin('brick', 0xb3966f);
export const STONE = skin('ashlar', 0xb9ad92);
export const TRIM = skin('plain', 0xbfb399);
const FRAME = skin('plain', 0x6f675a);
const STEEL = skin('plain', 0x5d6060);

/** Heights over the ground: the band between the floors, the beam on top, the eaves. */
export const [FLOOR, CROWN, EAVES] = [8.1, 15.7, 17.8];
const SILL = FLOOR + 1.35;

export type Style = { old: boolean; columns?: boolean; doors?: readonly number[] };

const low = (x: number): Opening => ({ x, y: 2.1, w: 2, h: 4.3, head: 'flat' });
const high = (x: number): Opening => ({
	x,
	y: SILL,
	w: 2.75,
	h: 5.55,
	head: 'round'
});

/** Half an Ionic column, standing on the band between the floors. */
function half(c: Clay, x: number): void {
	const [y, h, r] = [FLOOR + 0.55, CROWN - FLOOR - 0.55, 0.4];
	if (!c.detail) {
		box(c, [x, y, 0.18], [0.8, h, 0.36], TRIM, 'n down up');
		return;
	}
	box(c, [x, y, 0.3], [1.1, 0.72, 0.6], TRIM, 'n down');
	c.at(x, y + 0.72, 0.12, 0, () => {
		const top = h - 0.72;
		const profile: V2[] = [
			[r * 1.3, 0],
			[r * 1.3, r * 0.3],
			[r * 1.05, r * 0.6],
			[r, r * 0.7],
			[r * 0.98, top * 0.4],
			[r * 0.86, top - r]
		];
		lathe(c, profile, TRIM, { sides: 9, from: 0, to: Math.PI });
		box(c, [0, top - r * 0.3, r * 0.5], [r * 2.5, r * 0.3, r * 1.4], TRIM, 'n up');
		for (const s of [1, -1])
			c.at(s * r * 0.95, top - r * 0.66, 0, 0, () => {
				lying(
					c,
					[
						[r * 0.42, 0],
						[r * 0.42, r * 1.1]
					],
					TRIM,
					8
				);
				const end = Array.from({ length: 8 }, (_, i): V3 => {
					const a = (i / 8) * Math.PI * 2;
					return [Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 1.1];
				});
				c.flat(end, dim(TRIM, 0.85));
			});
	});
}

/** The frame of a lower window with its straight cornice, and of an upper one with its arch. */
function frames(c: Clay, a: Opening, b: Opening): void {
	if (!c.detail) return;
	surround(c, a, 0.3, 0.12, TRIM);
	surround(c, b, 0.32, 0.12, TRIM);
	box(c, [a.x, a.y + a.h + 0.55, 0.2], [a.w + 1.1, 0.24, 0.4], TRIM, 'n');
	box(c, [a.x, a.y - 0.5, 0.16], [a.w + 0.9, 0.2, 0.32], TRIM, 'n');
	box(c, [b.x, b.y + b.h - 0.02, 0.14], [0.42, 0.55, 0.28], TRIM, 'n');
	// A parapet of stone stands in the foot of each arch.
	box(c, [b.x, b.y, -0.12], [b.w, 0.85, 0.2], TRIM, 'n down');
}

/** Two uprights divide each arch in three. */
function uprights(c: Clay, holes: readonly Opening[], z: number): void {
	for (const o of holes)
		for (const s of [-1, 1])
			box(c, [o.x + s * 0.5, o.y, z], [0.09, o.h - 0.14, 0.08], FRAME, 'n up down');
}

/** A run of `n` bays from x0 to x1, both floors high, with all its bands. */
export function run(
	c: Clay,
	[x0, x1]: readonly [number, number],
	n: number,
	{ old, columns = false, doors = [] }: Style
): void {
	const w = (x1 - x0) / n;
	const at = Array.from({ length: n }, (_, i) => x0 + (i + 0.5) * w);
	const brick = old ? BRICK : MENDED;
	const glazing = { glass: PANES, lights: 2, frame: FRAME, deep: old ? 0.42 : 0.3, thin: true };
	const lows = at.map((x, i) =>
		doors.includes(i)
			? { x, y: 0.3, w: 2.9, h: 5.9, head: 'flat' as const, fill: { glass: OAK, deep: 0.7 } }
			: { ...low(x), fill: { bars: [0.34, 0.68] } }
	);
	const highs = at.map((x) => ({ ...high(x), fill: { lights: 1, bars: [0.42, 0.98] } }));
	wall(c, [x0, -1.2, x1, FLOOR], lows, brick, glazing);
	wall(c, [x0, FLOOR, x1, EAVES], c.detail ? highs : [], brick, glazing);
	const plain = lows.filter((_, i) => !doors.includes(i));
	for (const row of [plain, highs]) clearPanes(c, row, glazing.deep, true, true);
	if (c.detail) uprights(c, highs, 0.08 - glazing.deep);
	const line: V2[] = [
		[x0, 0],
		[x1, 0]
	];
	const foot: V2[] = [
		[0.16, -1.2],
		[0.16, 1],
		[0, 1.15]
	];
	moulding(c, line, 0, foot, old ? STONE : MENDED, false);
	if (!old) {
		mended(c, [x0, x1], at, w);
		return;
	}
	at.forEach((_, i) => {
		if (doors.includes(i)) portal(c, lows[i]!);
		else frames(c, lows[i]!, highs[i]!);
	});
	const band: V2[] = [
		[0, -0.55],
		[0.1, -0.5],
		[0.1, -0.1],
		[0.3, 0.05],
		[0.3, 0.2],
		[0.12, 0.28],
		[0.12, 0.55],
		[0, 0.6]
	];
	moulding(
		c,
		line,
		FLOOR,
		c.detail
			? band
			: [
					[0, -0.5],
					[0.25, 0],
					[0, 0.5]
				],
		TRIM,
		false
	);
	crown(c, [x0, x1], columns ? 0.3 : 0.06);
	if (columns) for (let i = 0; i <= n; i++) half(c, x0 + i * w);
}

function crown(c: Clay, [x0, x1]: readonly [number, number], proud: number): void {
	const h = EAVES - CROWN;
	if (c.detail) {
		beam(c, [x0, x1], CROWN, h, TRIM, { out: 0.75, proud, tooth: 0.2 });
		return;
	}
	const line: V2[] = [
		[x0, 0],
		[x1, 0]
	];
	const plain: V2[] = [
		[proud, 0],
		[proud, h * 0.66],
		[0.75, h * 0.8],
		[0, h]
	];
	moulding(c, line, CROWN, plain, TRIM, false);
}

function portal(c: Clay, o: Opening): void {
	surround(c, o, 0.6, 0.26, TRIM, false);
	box(c, [o.x, o.y + o.h + 0.75, 0.4], [o.w + 2.2, 0.36, 0.8], TRIM, 'n');
	for (let i = 0; i < 2; i++)
		box(
			c,
			[o.x, -1, 0.5 + i * 0.35],
			[o.w + 2.4 + i * 0.7, 1.3 - i * 0.16, 1 + i * 0.7],
			STONE,
			'n down'
		);
}

/** What the mended part has instead of stone: a lintel of upright bricks, and patches of colour. */
function mended(
	c: Clay,
	[x0, x1]: readonly [number, number],
	at: readonly number[],
	w: number
): void {
	const ledge: V2[] = [
		[0, 0],
		[0.32, 0.12],
		[0.32, 0.4],
		[0, 0.45]
	];
	const line: V2[] = [
		[x0, 0],
		[x1, 0]
	];
	moulding(c, line, EAVES - 0.45, ledge, dim(TRIM, 0.85), false);
	if (!c.detail) return;
	const shade = (k: number) => {
		const v = Math.abs(Math.sin(k * 12.9898 + x0) * 43758.5453) % 1;
		return dim(MENDED, 0.8 + 0.42 * v);
	};
	at.forEach((x, i) => {
		const a = low(x);
		// The bricks came out of the rubble: every wagon load was another colour.
		for (const [k, y0, y1] of [
			[0, 1.2, 3.4],
			[1, 3.4, 6.2],
			[2, 8.3, 11],
			[3, 11, 13.4],
			[4, 13.4, 17.2]
		] as const) {
			const pier = w - (k < 2 ? 2 : 2.75) - 0.05;
			const from = x + (w - pier) / 2;
			if (i + 1 < at.length)
				sheet(
					c,
					[
						[from, y0],
						[from + pier, y0],
						[from + pier, y1],
						[from, y1]
					],
					[],
					shade(i * 7 + k),
					0.006
				);
		}
		sheet(
			c,
			[
				[x - 1.3, a.y + a.h],
				[x + 1.3, a.y + a.h],
				[x + 1.4, a.y + a.h + 0.45],
				[x - 1.4, a.y + a.h + 0.45]
			],
			[],
			dim(MENDED, 0.78),
			0.012
		);
	});
}

/** The torn edge of the old wall: `s` says on which side of x the old brick stands. */
export function tear(c: Clay, x: number, s: 1 | -1): void {
	if (!c.detail) return;
	const steps = 22;
	const edge = Array.from({ length: steps + 1 }, (_, i): number => {
		const v = Math.abs(Math.sin(i * 78.233 + x) * 43758.5453) % 1;
		return x - s * (0.12 + 0.75 * v * Math.sin((i / steps) * Math.PI * 0.9 + 0.2));
	});
	for (let i = 0; i < steps; i++) {
		const [y0, y1] = [
			1.15 + (i * (CROWN - 1.15)) / steps,
			1.15 + ((i + 1) * (CROWN - 1.15)) / steps
		];
		const [a, b] = [Math.min(x, edge[i]!), Math.max(x, edge[i]!)];
		box(c, [(a + b) / 2, y0, 0.02], [b - a, y1 - y0, 0.05], BRICK, 'n down');
	}
}

/** The seven steel tubes that stand where the bomb took the piers. */
export function tubes(c: Clay, xs: readonly number[]): void {
	for (const x of xs) {
		if (c.detail)
			c.at(x, -0.6, 0.62, 0, () =>
				lathe(
					c,
					[
						[0.14, 0],
						[0.14, EAVES + 0.4]
					],
					STEEL,
					{ sides: 10 }
				)
			);
		else box(c, [x, -0.6, 0.62], [0.24, EAVES + 0.4, 0.24], STEEL, 'up down');
	}
}
