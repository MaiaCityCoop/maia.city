// The angel on the column, six metres of gilded bronze: a woman striding down on spread wings, a
// palm branch in one hand and a small goddess in the other. From the terrace one sees her outline.
import type { Clay, V2, V3 } from '../../../landmarks/kit/clay';
import { limb, lump } from '../../../landmarks/kit/ornament';
import { lathe } from '../../../landmarks/kit/shapes';
import { dim, GOLD, type Skin } from '../../../landmarks/kit/skins';

/** Folds of a robe: a turned body whose radius runs in and out around it, blown back at the hem. */
function robe(c: Clay, rows: readonly [y: number, r: number, back: number][], folds: number): void {
	const sides = c.detail ? folds * 4 : 8;
	const at = ([y, r, back]: readonly [number, number, number], k: number): V3 => {
		const a = (k / sides) * Math.PI * 2;
		const deep = 1 + 0.13 * Math.sin(a * folds) * Math.min(r / 0.5, 1);
		return [Math.cos(a) * r * deep, y, Math.sin(a) * r * deep * 0.82 - back];
	};
	for (let i = 0; i + 1 < rows.length; i++)
		for (let k = 0; k < sides; k++) {
			const dark = k % 4 === 0 ? 0.62 : 1;
			c.flat(
				[at(rows[i]!, k + 1), at(rows[i]!, k), at(rows[i + 1]!, k), at(rows[i + 1]!, k + 1)],
				GOLD,
				{
					shade: [dark, 1, 1, dark]
				}
			);
		}
}

/** One wing: long feathers in two rows that hang from a raised arm of bone. */
function wing(c: Clay, side: number): void {
	const n = c.detail ? 13 : 4;
	const bone = (t: number): V3 => [
		side * (0.18 + 1.55 * t),
		4.2 + 1.5 * Math.sin(t * 1.9) - 0.1 * t,
		-0.42 - 0.75 * t
	];
	for (let i = 0; i < 4; i++)
		limb(c, bone(i / 4), bone((i + 1) / 4), 0.13 - 0.02 * i, GOLD, 0.85, 6);
	for (const [long, off, tone] of [
		[2.7, 0, 0.86],
		[1.35, 0.05, 1]
	] as const)
		for (let i = 0; i < n; i++) {
			const t = (i + 0.5) / n;
			const [x, y, z] = bone(t);
			const fall = side * (0.1 + 0.62 * t);
			const reach = long * (0.55 + 0.45 * Math.sin(0.5 + 2.1 * t));
			const tip: V3 = [x + fall * reach, y - reach * (0.95 - 0.35 * t), z - 0.24 * reach];
			const w = (1.75 / n) * 1.05;
			const piece: V3[] = [
				[x - w, y, z + off],
				[x + w, y, z + off],
				[tip[0] + w * 0.6, tip[1] + 0.12, tip[2] + off],
				[tip[0], tip[1], tip[2] + off],
				[tip[0] - w * 0.6, tip[1] + 0.12, tip[2] + off]
			];
			const skin: Skin = dim(GOLD, tone * (i % 2 ? 0.9 : 1));
			c.flat([...piece].reverse(), skin);
			c.flat(
				piece.map(([a, b, d]): V3 => [a, b, d - 0.03]),
				skin
			);
		}
}

/** The angel with her feet at the origin, looking along +z. */
export function angel(c: Clay): void {
	robe(
		c,
		[
			[0, 0.72, 0.42],
			[0.7, 0.62, 0.28],
			[1.6, 0.52, 0.1],
			[2.5, 0.47, 0.02],
			[2.95, 0.36, 0],
			[3.2, 0.33, 0],
			[3.7, 0.41, -0.04],
			[4.05, 0.36, 0],
			[4.25, 0.14, 0]
		],
		c.detail ? 9 : 2
	);
	// The leg she steps forward with, bare to the knee, and her foot on the ball.
	limb(c, [0.2, 2.3, 0.2], [0.26, 1.25, 0.62], 0.24, GOLD, 0.7, 7);
	limb(c, [0.26, 1.25, 0.62], [0.24, 0.2, 0.36], 0.17, GOLD, 0.6, 7);
	const head: V2[] = [
		[0.13, 4.15],
		[0.13, 4.36],
		[0.23, 4.46],
		[0.26, 4.68],
		[0.2, 4.88],
		[0, 4.98]
	];
	lathe(c, head, GOLD, { sides: c.detail ? 10 : 5 });
	if (c.detail) lump(c, [0, 4.7, -0.24], [0.17, 0.16, 0.14], GOLD, 7);
	for (const side of [-1, 1]) wing(c, side);
	// Right arm down and out with the branch of palm, left arm forward with the little goddess.
	limb(c, [-0.38, 3.98, 0], [-0.86, 3.35, 0.24], 0.13, GOLD, 0.8, 6);
	limb(c, [-0.86, 3.35, 0.24], [-1.18, 3.55, 0.78], 0.1, GOLD, 0.8, 6);
	limb(c, [0.38, 3.98, 0], [0.82, 3.6, 0.42], 0.13, GOLD, 0.8, 6);
	limb(c, [0.82, 3.6, 0.42], [0.98, 3.95, 0.95], 0.1, GOLD, 0.8, 6);
	pallas(c, [0.98, 3.95, 0.95]);
	if (!c.detail) return;
	for (let i = 0; i < 9; i++) {
		const t = i / 9;
		const root: V3 = [-1.18 - 0.2 * t, 3.4 + 1.5 * t, 0.78 + 0.25 * t];
		for (const s of [-1, 1])
			limb(
				c,
				root,
				[root[0] + s * 0.26 * (1 - 0.5 * t), root[1] + 0.3, root[2]],
				0.03,
				GOLD,
				0.3,
				3
			);
	}
}

/** The small Pallas in her hand. */
function pallas(c: Clay, [x, y, z]: V3): void {
	const small: V2[] = [
		[0.13, 0],
		[0.1, 0.3],
		[0.12, 0.5],
		[0.05, 0.6],
		[0.07, 0.7],
		[0, 0.8]
	];
	c.at(x, y, z, 0, () => lathe(c, small, GOLD, { sides: 6 }));
}
