// The wall of the Maximilian style in burnt clay. Each axis is built like the nave of a cathedral:
// an arcade below, a row of small arches over it, a tall window on top, all between shafts that
// rise from the pavement to the cornice.
import type { Clay, V2, V3 } from '../kit/clay';
import { arches } from '../kit/gothic';
import { jamb, sheet } from '../kit/openings';
import { box, cornice, lathe, ledge } from '../kit/shapes';
import { dim, PANES, skin, type Skin } from '../kit/skins';
import { band, wash } from './kit-fronts';
import { chance, glowing, lampOf, pane } from './kit-panes';

// Burnt clay, cleaned from 1999 to 2009: a light yellowish beige. The picture of plaster is the
// quiet one; the one of cut stone made a front of 172 metres look sooty.
export const TERRA = skin('plaster', 0xd6c39f);
export const PALE = skin('plain', 0xe0d2b2);
export const ROSE = skin('plain', 0xc3a585);
export const OPEN = skin('carved', 0xe4d6b6);
export const ROOF = skin('copper', 0x7d8781);
const FRAME = skin('plain', 0x8c8378);

/** The heights of one front: top of the arcade, of the small arches, of the wall, over the ground. */
export type Order = { low: number; mid: number; top: number };

/** An arch of this wall: where its sill is, how wide and high, how deep its glass lies. */
type Arch = { x: number; y: number; w: number; h: number; deep: number; bars: number; rim: number };

/** Its outline: straight sides and two arcs that meet in a point. */
function pointed({ x, y, w, h }: Arch, steps: number, by = 0): V2[] {
	const half = w / 2 + by;
	const spring = y + h - (w / 2) * Math.sqrt(3);
	const arc = Array.from({ length: steps + 1 }, (_, i): V2 => {
		const a = ((i / steps) * Math.PI) / 3;
		return [Math.cos(a) * 2 * half - half, spring + Math.sin(a) * 2 * half];
	});
	const left = arc.slice(0, -1).reverse();
	return [
		[x - half, y - by],
		[x + half, y - by],
		...arc.map(([u, v]): V2 => [x + u, v]),
		...left.map(([u, v]): V2 => [x - u, v])
	];
}

const stepsOf = (c: Clay, w: number) => (c.detail ? (w > 3.3 ? 5 : w > 2 ? 4 : 3) : 2);

/** Its glass with the plain bars of 1953, its sides and a rim that stands out of the wall. */
function fill(c: Clay, o: Arch): void {
	const ring = pointed(o, stepsOf(c, o.w));
	// From afar the arch lies on the wall instead of in it: half the triangles, the same picture.
	const back = c.detail ? -o.deep : 0.15;
	const hole = { ...o, head: 'point' as const };
	if (o.bars) mirror(c, hole, ring, back);
	else pane(c, hole, ring, back);
	if (!c.detail) return;
	jamb(c, ring, 0, back, TERRA);
	if (o.bars) glowing(c, lampOf(c, hole), () => blinds(c, o, back + 0.02));
	const bar = (x: number, y: number, w: number, h: number) =>
		box(c, [x, y, back + 0.06], [w, h, 0.12], FRAME, 'n up down');
	if (o.bars) {
		for (const k of [-1 / 6, 1 / 6]) bar(o.x + k * o.w, o.y, 0.11, o.h * 0.86);
		for (let k = 1; k <= o.bars; k++)
			bar(o.x, o.y + (k * o.h * 0.82) / o.bars, o.w * (k === o.bars ? 0.62 : 1), 0.1);
		bar(o.x, o.y, o.w, 0.16);
	}
	const outer = pointed(o, stepsOf(c, o.w), o.rim);
	const out = 0.18;
	for (let i = 1; i < ring.length; i++) {
		const j = (i + 1) % ring.length;
		const [p, q, r, t] = [ring[i]!, ring[j]!, outer[j]!, outer[i]!];
		c.flat(
			[
				[...t, out],
				[...r, out],
				[...q, out],
				[...p, out]
			],
			PALE
		);
		c.flat(
			[
				[...t, 0],
				[...r, 0],
				[...r, out],
				[...t, out]
			],
			PALE
		);
		if (o.rim > 0.15)
			c.flat(
				[
					[...p, out],
					[...q, out],
					[...q, 0],
					[...p, 0]
				],
				PALE
			);
	}
}

/** What tall panes give back by day: open sky, a cloud, the trees over there, or a dim room. */
const SKY = [0x2b333b, 0x4d5c68, 0x71828d, 0x8c989c, 0x56625a].map((hex) => skin('plain', hex));
function mirror(c: Clay, o: Arch & { head: 'point' }, ring: readonly V2[], z: number): void {
	if (lampOf(c, o)) {
		pane(c, o, ring, z);
		return;
	}
	const at = Math.floor(chance(c, o.x, o.y, 5) * SKY.length);
	const shade = ring.map(([, y]) => 0.4 + (0.8 * (y - o.y)) / o.h);
	c.flat(
		ring.map(([x, y]): V3 => [x, y, z]),
		SKY[at]!,
		{ shade }
	);
}

const BLINDS = [0xb5ac97, 0x9d988b, 0xc4bca8, 0x8b9094].map((hex) => skin('plain', hex));
const ROOM = skin('plain', 0x14171a);
/**
 * Offices behind a tall window: each of its three lights has its own blind, let down some way, and
 * now and then one stands open. The arcade below has curtains, or nothing.
 */
function blinds(c: Clay, o: Arch, z: number): void {
	const high = o.h - o.w * 0.87;
	const row = chance(c, o.x, o.y);
	const part = (k: number, y0: number, y1: number, s: Skin, off = 0, lean = 0) => {
		const [x0, x1] = [o.x + (k / 3 - 0.5) * o.w, o.x + ((k + 1) / 3 - 0.5) * o.w];
		c.flat(
			[
				[x0, y0, z + off],
				[x1, y0, z + off],
				[x1, y1, z + off + lean],
				[x0, y1, z + off + lean]
			],
			s
		);
	};
	const tone = BLINDS[Math.floor(chance(c, o.x, o.y, 9) * 4)]!;
	const open = Math.floor(chance(c, o.x, o.y, 6) * 9);
	for (let k = 0; k < 3; k++) {
		const own = chance(c, o.x, o.y, k + 1);
		if (k === open && o.bars > 3) {
			part(k, o.y + high * 0.36, o.y + high * 0.68, ROOM, 0.01);
			part(k, o.y + high * 0.36, o.y + high * 0.68, SKY[3]!, 0.03, 0.4);
			continue;
		}
		if (o.bars < 4) {
			if (row < 0.5 && (k !== 1 || row < 0.12)) part(k, o.y, o.y + high, dim(tone, 0.8));
			continue;
		}
		if (row > 0.75 || own > 0.75) continue;
		part(k, o.y + high * (0.95 - 0.75 * row - 0.25 * own), o.y + high, tone);
	}
}

type Axis = { x: number; w: number; order: Order };

function archesOf({ x, w, order }: Axis, detail: 0 | 1): Arch[] {
	const { low, mid, top } = order;
	const arcade = { x, y: 0.12, w: w * 0.68, h: low - 1.5, deep: 1.7, bars: 3, rim: 0.26 };
	const high = { x, y: mid + 0.9, w: w * 0.58, h: top - mid - 3.1, deep: 0.6, bars: 4, rim: 0.24 };
	const h = mid - low - 1.35;
	const small = (k: number, wide: number): Arch => ({
		x: x + k * w * 0.235,
		y: low + 0.75,
		w: w * wide,
		h,
		deep: 0.4,
		bars: 0,
		rim: 0.1
	});
	return [arcade, high, ...(detail ? [-1, 0, 1].map((k) => small(k, 0.17)) : [])];
}

/** A round boss with a sunk face. */
function boss(c: Clay, x: number, y: number, r: number): void {
	c.at(x, y, 0, 0, () => {
		const ring = (q: number, z: number): V3[] =>
			Array.from({ length: 7 }, (_, i): V3 => {
				const a = ((i + 0.5) / 7) * Math.PI * 2;
				return [Math.cos(a) * r * q, Math.sin(a) * r * q, z];
			});
		const [foot, rim, face] = [ring(1.15, 0), ring(1, 0.16), ring(0.62, 0.05)];
		for (let i = 0; i < 7; i++) {
			const j = (i + 1) % 7;
			c.flat([foot[i]!, foot[j]!, rim[j]!, rim[i]!], PALE);
			c.flat([rim[i]!, rim[j]!, face[j]!, face[i]!], ROSE);
		}
		c.flat(face, ROSE);
	});
}

/** What stands out of the wall in one axis between its arches. */
function carving(c: Clay, { x, w, order }: Axis): void {
	const { low, mid, top } = order;
	for (const s of [-0.5, 0.5])
		round(c, x + s * w * 0.235, low + 0.7, mid - low - 1.9, 0.09, 0.16, 4);
	for (const s of [-1, 1]) {
		boss(c, x + s * w * 0.3, low - 1.4, w * 0.07);
		boss(c, x + s * w * 0.29, top - 2.8, w * 0.06);
	}
	// The field under the tall window, with its row of leaves.
	box(c, [x, mid + 0.25, 0.05], [w * 0.6, 0.5, 0.1], OPEN, 'n');
}

/** A thin round shaft. */
function round(c: Clay, x: number, y: number, h: number, r: number, z: number, n = 5): void {
	const foot: V2[] = [
		[r * 1.6, 0],
		[r, r * 2.2],
		[r * 0.95, h - r * 3],
		[r * 1.8, h]
	];
	c.at(x, y, z, 0, () => lathe(c, foot, PALE, { sides: n }));
}

/** The shaft between two axes: a pier with a round one before it, and a leafed head in each floor. */
function shaft(c: Clay, x: number, w: number, { low, mid, top }: Order): void {
	const wide = w * 0.17;
	box(c, [x, -1.5, 0.16], [wide, top + 0.6, 0.32], TERRA, 'n down up');
	if (!c.detail) return;
	box(c, [x, -1.5, 0.28], [wide * 1.5, 2.6, 0.56], TERRA, 'n down');
	const r = wide * 0.26;
	const runs = [
		[1.1, low - 1.3],
		[low + 0.1, mid - low - 0.4],
		[mid + 0.2, top - mid - 1.2]
	] as const;
	for (const [y, h] of runs) {
		round(c, x, y, h, r, 0.36);
		box(c, [x, y + h - 0.12, 0.3], [wide * 1.35, 0.3, 0.62], PALE, 'n');
	}
}

/** The cornice with its frieze of arches, the pierced parapet and a leaf over each shaft. */
function crown(c: Clay, w: number, n: number, top: number): void {
	band(c, [0, w], top - 0.7, (c.detail ? cornice : ledge)(0.85, 0.95), PALE, 0.02);
	const d = 0.24;
	const y = top + 0.2;
	box(c, [w / 2, y, d / 2 - 0.1], [w, 0.95, d], c.detail ? OPEN : PALE, 'down', PALE);
	if (!c.detail) return;
	arches(c, [0, w], top - 1.45, 0.85, 0.17, 1.1, PALE);
	box(c, [w / 2, y + 0.95, d / 2 - 0.1], [w, 0.14, d * 1.6], PALE, 'none');
	for (let i = 0; i <= n; i++) {
		const x = (i * w) / n;
		box(c, [x, y - 0.1, d / 2], [0.42, 1.3, 0.42], PALE, 'down');
		c.at(x, y + 1.2, d / 2, Math.PI / 4, () => lathe(c, LEAF, PALE, { sides: 4, faces: true }));
	}
}
const LEAF: V2[] = [
	[0.2, 0],
	[0.12, 0.1],
	[0.27, 0.35],
	[0.17, 0.6],
	[0, 0.95]
];

/** A whole front of `n` axes in the frame of a wall `w` metres long. */
export function nave(c: Clay, w: number, n: number, order: Order, skin: Skin = TERRA): void {
	const each = w / n;
	const axes = Array.from({ length: n }, (_, i): Axis => ({ x: (i + 0.5) * each, w: each, order }));
	const holes = axes.flatMap((a) => archesOf(a, c.detail));
	const edge: V2[] = [
		[0, -1.5],
		[w, -1.5],
		[w, order.top],
		[0, order.top]
	];
	sheet(c, edge, c.detail ? holes.map((o) => pointed(o, stepsOf(c, o.w))) : [], skin);
	for (const o of holes) fill(c, o);
	for (const a of axes) {
		if (c.detail) carving(c, a);
		else {
			const y = order.low + 0.7;
			wash(c, [a.x - each * 0.3, y, a.x + each * 0.3, order.mid - 0.7], dim(PANES, 0.12), {
				off: 0.06
			});
		}
	}
	for (let i = 0; i <= n; i++) shaft(c, i * each, each, order);
	const rim = c.detail ? cornice : ledge;
	if (c.detail) band(c, [0, w], order.low - 0.35, rim(0.5, 0.65), PALE, 0.1);
	band(c, [0, w], order.mid - 0.25, rim(0.42, 0.5), PALE, 0.1);
	crown(c, w, n, order.top);
}
