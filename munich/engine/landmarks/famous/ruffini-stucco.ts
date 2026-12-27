// What the plasterers and painters of 1905 put on the Ruffinihaus: shells and garlands over the
// windows, oval pictures, six townspeople in their niches, a tower that no longer stands, and the
// little monk of the city's arms.
import type { Clay, V2, V3 } from '../kit/clay';
import { figure, limb, lump } from '../kit/ornament';
import { box } from '../kit/shapes';
import { dim, GOLD, type Skin, skin } from '../kit/skins';
import { bead, framed, patchwork, wash } from './kit-fronts';

export const WHITE = skin('plain', 0xe9e3d3);
const SAGE = skin('plaster', 0xa3a798);
const ROSE = skin('plaster', 0xbfa396);
const SKY = skin('plaster', 0xb0b6b2);
const OCHRE = skin('plaster', 0xc2b190);
const RUST = skin('plaster', 0x96654f);
export const TONES = [SAGE, ROSE, SKY, OCHRE] as const;

/** An oval outline. */
export const oval = (x: number, y: number, w: number, h: number, n = 14): V2[] =>
	Array.from({ length: n }, (_, i): V2 => {
		const a = (i / n) * Math.PI * 2;
		return [x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * h) / 2];
	});

/** A raised rim that follows an outline. */
export function rim(c: Clay, ring: readonly V2[], w: number, out: number, s: Skin): void {
	const n = ring.length;
	const mx = ring.reduce((t, p) => t + p[0], 0) / n;
	const my = ring.reduce((t, p) => t + p[1], 0) / n;
	const wide = ring.map(([x, y]): V2 => {
		const l = Math.hypot(x - mx, y - my) || 1;
		return [x + ((x - mx) / l) * w, y + ((y - my) / l) * w];
	});
	const at = ([x, y]: V2, z: number): V3 => [x, y, z];
	ring.forEach((p, i) => {
		const j = (i + 1) % n;
		const [q, a, b] = [ring[j]!, wide[i]!, wide[j]!];
		c.flat([at(a, 0), at(b, 0), at(b, out), at(a, out)], s);
		c.flat([at(a, out), at(b, out), at(q, out), at(p, out)], s);
		c.flat([at(p, out), at(q, out), at(q, 0), at(p, 0)], s);
	});
}

/** Leaves and fruit hanging between two points. */
export function garland(c: Clay, x: number, y: number, w: number, s: Skin): void {
	for (let i = -2; i <= 2; i++) {
		const t = i / 2;
		const size = 0.13 - 0.03 * Math.abs(t);
		bead(c, [x + (t * w) / 2, y - (1 - t * t) * w * 0.2], [size * 1.25, size, 0.13], s);
	}
}

/** A shell in a curled frame, as it sits over a window or in a panel. */
export function cartouche(c: Clay, x: number, y: number, size: number, tone: Skin): void {
	patchwork(c, oval(x, y, size * 0.8, size, 10), tone, 0.05);
	rim(c, oval(x, y, size * 0.8, size, 10), size * 0.12, 0.1, WHITE);
	for (const k of [-1, 1])
		bead(c, [x + k * size * 0.5, y - size * 0.28], [size * 0.2, size * 0.16, 0.14], WHITE);
	bead(c, [x, y + size * 0.62], [size * 0.18, size * 0.2, 0.16], WHITE);
	bead(c, [x, y], [size * 0.17, size * 0.24, 0.13], WHITE);
}

/** A painted stem with leaves to both sides, climbing the wall between two windows. */
export function tendril(c: Clay, x: number, y: number, h: number, s: Skin): void {
	const stem = dim(s, 0.86);
	wash(c, [x - 0.02, y, x + 0.02, y + h], stem);
	const n = Math.round(h / 0.36);
	for (let i = 0; i < n; i++) {
		const v = y + ((i + 0.3) * h) / n;
		const k = (i % 2 ? 1 : -1) * (0.17 + 0.07 * Math.sin(i * 1.3));
		const leaf: V2[] = [
			[x, v],
			[x + k, v + 0.05],
			[x + k * 1.25, v + 0.24],
			[x + k * 0.3, v + 0.2]
		];
		patchwork(c, k > 0 ? leaf : leaf.reverse(), i % 5 === 2 ? TONES[1] : s, 0.04);
	}
}

/** A flat panel with a frame, coloured inside, and something in its middle. */
export function panel(c: Clay, x: number, y: number, w: number, h: number, k: number): void {
	const tone = TONES[k % TONES.length]!;
	patchwork(
		c,
		[
			[x - w / 2, y],
			[x + w / 2, y],
			[x + w / 2, y + h],
			[x - w / 2, y + h]
		],
		tone
	);
	framed(c, [x - w / 2, y, x + w / 2, y + h], 0.07, WHITE, 0.05);
	if (k % 2) garland(c, x, y + h * 0.75, w * 0.7, WHITE);
	else cartouche(c, x, y + h / 2, Math.min(h, w) * 0.62, dim(tone, 0.8));
}

/** One of the six townspeople in a shallow niche. */
export function citizen(c: Clay, x: number, y: number, k: number): void {
	const [w, h] = [1, 2.1];
	const head = Array.from({ length: 7 }, (_, i): V2 => {
		const a = (i / 6) * Math.PI;
		return [x + (Math.cos(a) * w) / 2, y + h - w / 2 + (Math.sin(a) * w) / 2];
	});
	const ring: V2[] = [[x - w / 2, y], [x + w / 2, y], ...head];
	patchwork(c, ring, TONES[k % 4]!);
	rim(c, ring, 0.12, 0.1, WHITE);
	box(c, [x, y - 0.14, 0.12], [w + 0.4, 0.14, 0.24], WHITE, 'n');
	figure(c, [x, y, 0.04], 1.62, WHITE, k % 2 ? 0.4 : -0.3);
	if (k % 3 === 1) limb(c, [x + 0.3, y, 0.2], [x + 0.36, y + 1.7, 0.2], 0.02, OCHRE, 1);
	if (k % 3 === 2) lump(c, [x, y + 1.555, 0.05], [0.17, 0.045, 0.16], dim(WHITE, 0.9), 9);
}

// The colours of the fresco, a hundred years in the rain.
const [AIR, CLAY, WARM, LEAF, HOLE] = [0xb3bab6, 0x9c7b6b, 0xc7b795, 0x99a08c, 0x6b5f55].map(
	(hex) => skin('plaster', hex)
) as [Skin, Skin, Skin, Skin, Skin];

/** The painting of the gate tower that gave the house its name. */
export function tower(c: Clay, x: number, y: number, w: number, h: number): void {
	const rect = (u0: number, v0: number, u1: number, v1: number, s: Skin, z: number) =>
		patchwork(
			c,
			[
				[x + u0 * w, y + v0 * h],
				[x + u1 * w, y + v0 * h],
				[x + u1 * w, y + v1 * h],
				[x + u0 * w, y + v1 * h]
			],
			s,
			z
		);
	const roof = (u: number, v: number, half: number, up: number, z: number) =>
		patchwork(
			c,
			[
				[x + (u - half) * w, y + v * h],
				[x + (u + half) * w, y + v * h],
				[x + u * w, y + (v + up) * h]
			],
			CLAY,
			z
		);
	rect(-0.5, 0, 0.5, 1, AIR, 0.035);
	const hill = [
		[x - w / 2, y + h * 0.1],
		[x + w / 2, y + h * 0.1],
		[x + w / 2, y + h * 0.3],
		[x + w * 0.2, y + h * 0.36],
		[x - w * 0.2, y + h * 0.3],
		[x - w / 2, y + h * 0.4]
	] as V2[];
	patchwork(c, hill, LEAF, 0.04);
	rect(-0.5, 0, 0.5, 0.14, dim(WARM, 0.85), 0.045);
	for (const [u, v, half] of [
		[-0.34, 0.34, 0.15],
		[0.36, 0.3, 0.13]
	] as const) {
		rect(u - half, 0.1, u + half, v, WHITE, 0.05);
		roof(u, v, half * 1.1, 0.14, 0.055);
	}
	rect(-0.16, 0.1, 0.16, 0.7, dim(WARM, 1.15), 0.06);
	// The shaded side of the tower, its ledges, and the wall that ran on from the gate.
	rect(0.05, 0.1, 0.16, 0.7, dim(WARM, 0.8), 0.063);
	for (const v of [0.34, 0.52, 0.66]) rect(-0.18, v, 0.18, v + 0.018, dim(WARM, 1.25), 0.068);
	for (const u of [-0.44, -0.33, 0.29, 0.4]) rect(u, 0.18, u + 0.04, 0.24, HOLE, 0.056);
	rect(-0.075, 0.1, 0.075, 0.28, HOLE, 0.07);
	for (const v of [0.4, 0.55]) rect(-0.04, v, 0.04, v + 0.07, HOLE, 0.07);
	roof(0, 0.7, 0.19, 0.2, 0.065);
	framed(c, [x - w / 2, y, x + w / 2, y + h], 0.14, WHITE, 0.08);
}

/** The little monk with his book, arms spread, in a round field. */
export function monk(c: Clay, x: number, y: number, size: number): void {
	const field = oval(x, y, size, size * 1.15, 18);
	patchwork(c, field, dim(OCHRE, 1.1), 0.05);
	rim(c, field, size * 0.09, 0.14, WHITE);
	const black = skin('plain', 0x2c2723);
	const k = size * 0.36;
	lump(c, [x, y - k * 0.35, 0.06], [k * 0.5, k * 0.85, 0.14], black, 9);
	lump(c, [x, y + k * 0.62, 0.1], [k * 0.27, k * 0.3, 0.14], black, 8);
	lump(c, [x, y + k * 0.62, 0.17], [k * 0.17, k * 0.2, 0.1], skin('plain', 0xd0a184), 7);
	for (const s of [-1, 1])
		limb(c, [x + s * k * 0.3, y + k * 0.2, 0.1], [x + s * k, y + k * 0.35, 0.12], k * 0.15, black);
	box(c, [x - k * 1.05, y + k * 0.25, 0.12], [k * 0.3, k * 0.4, 0.08], RUST, 'n');
	box(c, [x, y - k * 0.9, 0.18], [k * 0.12, k * 1.2, 0.03], GOLD, 'n');
}
