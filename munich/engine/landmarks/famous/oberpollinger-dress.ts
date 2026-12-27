// What makes the Oberpollinger light and lively: white windows of many small panes with cloth close
// behind them, geraniums that hang in bushes over the balconies, rain pipes of dark copper, and the
// stone shoulder that sweeps down from the great cornice at the east end.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Opening, outline, sheet } from '../kit/openings';
import { lump } from '../kit/ornament';
import { box, ledge } from '../kit/shapes';
import { dim, type Skin, skin } from '../kit/skins';
import { cloth } from './kit-cloth';
import { type Hole, pierced, run } from './kit-neuhauser';
import { sash } from './kit-panes';

const WHITE = skin('plain', 0xe9e3d7);

/** A wall with white windows: two wings under a fanlight, each cut into small panes. */
export function gridded(
	c: Clay,
	edge: readonly V2[],
	holes: readonly Opening[],
	wall: Skin,
	sill: Skin
): void {
	if (!c.detail) {
		// Seen as a whole such a window is as pale as its bars: the picture is laid on small.
		const fine = holes.map((o): Hole => {
			const [u, v] = [Math.max(Math.round(o.w / 0.6), 1), Math.max(Math.round(o.h / 0.85), 1)];
			return { ...o, sash: { u, v } };
		});
		pierced(c, edge, fine, wall);
		return;
	}
	sheet(
		c,
		edge,
		holes.map((o) => outline(o, 1)),
		wall
	);
	for (const o of holes) {
		const [across, up] = [
			Math.max(Math.round(o.w / 0.6), 1) * 2,
			Math.max(Math.round(o.h / 0.42), 2)
		];
		const how = { frame: WHITE, deep: 0.3, across, up, bar: 0.028, lived: 0 };
		sash(c, o, wall, { ...how, transom: o.h > 2 ? Math.round(up * 0.68) / up : 0 });
		cloth(c, o, -0.285, 0.93);
		box(c, [o.x, o.y - 0.16, 0.08], [o.w + 0.3, 0.16, 0.22], sill, 'n');
	}
}

const RED = skin('flowers', 0xc22c20);
const ORANGE = skin('flowers', 0xb83f20);
const LEAF = skin('flowers', 0x3d6a2c);
/** Geraniums along x: green bushes that spill over the rail, in flower at the top and in drops. */
export function flowers(c: Clay, length: number, y: number, z: number): void {
	if (!c.detail) {
		const n = Math.max(Math.round(length / 1.1), 1);
		for (let i = 0; i < n; i++) {
			const v = Math.abs(Math.sin(i * 7.7 + length) * 43.7) % 1;
			const w = length / n;
			box(
				c,
				[(i + 0.5) * w, y - 0.35 - v * 0.15, z + 0.1],
				[w, 0.7 + v * 0.3, 0.4],
				i % 3 ? ORANGE : RED,
				'n down'
			);
		}
		return;
	}
	const n = Math.round(length / 0.042);
	for (let i = 0; i < n; i++) {
		const v = (k: number) => Math.abs(Math.sin(i * 12.9 + k * 78.2 + length) * 43758.5) % 1;
		const x = ((i + 0.5 + (v(1) - 0.5) * 0.9) * length) / n;
		const [r, drop] = [0.075 + 0.065 * v(2), v(3)];
		// Red ones stand upright behind; orange ones and their leaves hang down in front.
		const back = i % 3 === 0;
		const at: V3 = back
			? [x, y + 0.12 + 0.24 * drop, z - 0.08]
			: [x, y + 0.16 - 0.55 * drop, z + 0.12 + 0.14 * v(4)];
		const tone = v(5) < 0.16 ? LEAF : back ? RED : ORANGE;
		lump(c, at, [r * 1.25, r * (back ? 0.9 : 1.35), r], tone, 5);
	}
	box(c, [length / 2, y - 0.12, z], [length, 0.24, 0.26], LEAF, 'n down');
}

const PIPE = skin('copper', 0x35322d);
/** A rain pipe in the corner of a recess, with its hopper under the gutter and its clamps. */
export function downpipe(c: Clay, x: number, y0: number, y1: number): void {
	if (!c.detail) {
		box(c, [x, y0, 0.12], [0.17, y1 - y0, 0.17], PIPE, 'n up down');
		return;
	}
	box(c, [x, y0, 0.14], [0.16, y1 - y0, 0.16], PIPE, 'n up down');
	box(c, [x, y1 - 0.5, 0.2], [0.42, 0.42, 0.36], PIPE, 'n');
	for (let y = y0 + 1.6; y < y1 - 1; y += 2.4) box(c, [x, y, 0.15], [0.22, 0.08, 0.2], PIPE, 'n');
}

/**
 * The shoulder: a broad pier in the plane of the street that sweeps back in a fluted S to the
 * cornice of the wall behind it. From x0 to x1, from y0 up to y1, `deep` metres back.
 */
export function shoulder(
	c: Clay,
	[x0, x1]: V2,
	[y0, y1]: V2,
	deep: number,
	[wall, trim]: readonly [Skin, Skin]
): void {
	const n = c.detail ? 9 : 3;
	const foot = 0.2;
	const at = (i: number): V2 => {
		const t = i / n;
		return [foot - (deep + foot - 0.12) * t * t * (3 - 2 * t), y0 + (y1 - y0) * t];
	};
	const flutes = c.detail ? 5 : 1;
	for (let i = 0; i < n; i++) {
		const [[az, ay], [bz, by]] = [at(i), at(i + 1)];
		for (let k = 0; k < flutes; k++) {
			const w = (x1 - x0) / flutes;
			const [a, b, m] = [x0 + k * w, x0 + (k + 1) * w, x0 + (k + 0.5) * w];
			const dip = c.detail ? 0.05 : 0;
			const strip = (p: number, q: number, dp: number, dq: number, tone: number) =>
				c.flat(
					[
						[p, ay, az - dp],
						[q, ay, az - dq],
						[q, by, bz - dq],
						[p, by, bz - dp]
					],
					dim(trim, tone)
				);
			strip(a, m, 0, dip, 0.86);
			strip(m, b, dip, 0, 1.04);
		}
		for (const [x, s] of [
			[x0, -1],
			[x1, 1]
		] as const) {
			const cheek: V3[] = [
				[x, ay, -deep],
				[x, by, -deep],
				[x, by, bz],
				[x, ay, az]
			];
			c.flat(s < 0 ? cheek.reverse() : cheek, wall);
		}
	}
	run(c, x0 - 0.06, x1 + 0.06, y0 - 0.3, ledge(0.26, 0.34), trim, 0.05);
}
