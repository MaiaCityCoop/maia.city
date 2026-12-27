// What the skyline keeps of figures: a crowd in a gable, a carved band and a statue in its niche are
// flat pale shapes there, so that nothing one looks at goes out when the small parts do.
import type { Clay, V2, V3 } from '../kit/clay';
import type { Skin } from '../kit/skins';

/** Somebody as cut from paper, `h` metres high: robe, shoulders and head. */
export function cutout(c: Clay, [x, y, z]: V3, h: number, skin: Skin, wide = 1, neck = true): void {
	const piece = ([a, p]: V2, [b, q]: V2, low: number, high: number) =>
		c.flat(
			[
				[x - a * h * wide, y + p * h, z],
				[x + a * h * wide, y + p * h, z],
				[x + b * h * wide, y + q * h, z],
				[x - b * h * wide, y + q * h, z]
			],
			skin,
			{ shade: [low * 0.82, low, high, high * 0.82] }
		);
	piece([0.15, 0], [0.15, 0.78], 0.72, 0.96);
	if (neck) piece([0.15, 0.78], [0.05, 0.86], 0.96, 0.9);
	piece([0.066, neck ? 0.85 : 0.77], [0.05, 0.99], 0.86, 1);
}

/** The figures of a gable whose tip is over `mid`: tall in the middle, lying in the corners. */
export function crowd(
	c: Clay,
	[mid, y, z]: V3,
	[half, rise]: V2,
	skin: Skin,
	n = 5,
	wide = 1.5
): void {
	cutout(c, [mid, y, z], rise * 0.82, skin, wide);
	for (const s of [1, -1])
		for (let i = 1; i <= n; i++) {
			const t = (i / (n + 1)) * 0.92;
			const tall = rise * (1 - t) * (i % 2 ? 0.8 : 0.68);
			cutout(c, [mid + s * half * t, y, z], tall, skin, wide * (1 + t * 0.9), i < 4);
		}
}

/** A carved band from x0 to x1: people close together, no two of one height, a horse now and then. */
export function carvedBand(
	c: Clay,
	[x0, x1]: V2,
	[y, h]: V2,
	z: number,
	skin: Skin,
	each = 1.45
): void {
	const n = Math.max(Math.round((x1 - x0) / each), 1);
	for (let i = 0; i < n; i++) {
		const v = Math.abs(Math.sin(i * 12.9 + x1) * 43758.5) % 1;
		const x = x0 + ((i + 0.5) * (x1 - x0)) / n;
		if (i % 4 === 2)
			c.flat(
				[
					[x - 0.75, y + h * 0.28, z],
					[x + 0.6, y + h * 0.3, z],
					[x + 0.85, y + h * 0.72, z],
					[x - 0.6, y + h * 0.55, z]
				],
				skin,
				{ shade: [0.7, 0.8, 1, 0.92] }
			);
		cutout(c, [x, y, z], h * (0.72 + 0.2 * v), skin, 0.95 + 0.35 * v, false);
	}
}
