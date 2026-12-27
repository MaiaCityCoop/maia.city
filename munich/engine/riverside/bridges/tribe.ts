// The seated figures at the corners of the Luitpoldbrücke, the four tribes of Bavaria. Their pose is
// real, a shield at the side and a cloak over the seat; faces and folds are by eye, not measured.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { wheel } from '../../landmarks/kit/classic';
import { limb, lump } from '../../landmarks/kit/ornament';
import { box, lathe, polygon, prism } from '../../landmarks/kit/shapes';
import { dim, type Skin } from '../../landmarks/kit/skins';

/** From the feet to the knees: [radius, height], wide at the hem. */
const SKIRT: readonly V2[] = [
	[0.66, 0],
	[0.64, 0.12],
	[0.55, 0.6],
	[0.56, 1.05],
	[0.5, 1.3],
	[0.28, 1.46],
	[0, 1.5]
];
/** From the hips to the neck. */
const TRUNK: readonly V2[] = [
	[0.46, 0],
	[0.44, 0.25],
	[0.36, 0.6],
	[0.45, 0.98],
	[0.48, 1.2],
	[0.36, 1.38],
	[0.14, 1.48],
	[0.12, 1.66]
];

/** Somebody of stone who sits, twice as large as life, and looks along +z. */
export function seated(c: Clay, stone: Skin): void {
	const dark = dim(stone, 0.9);
	box(c, [0, 0, -0.1], [1.7, 1.25, 1.2], stone);
	if (!c.detail) {
		prism(c, polygon(6, 0.6), 0, 3.3, stone, { taper: 0.3 });
		return;
	}
	const turned = (at: V3, size: V3, line: readonly V2[], skin: Skin) =>
		c.at(...at, 0, () => lathe(c, line, skin, { sides: 20 }), size);
	turned([0, 0, 0.72], [1, 1, 0.72], SKIRT, stone);
	turned([0, 1.22, -0.05], [1, 1, 0.72], TRUNK, stone);
	// Folds fall from the knees and run together between the feet.
	for (const [x, z] of [
		[-0.5, 0.95],
		[-0.24, 1.14],
		[0.02, 1.02],
		[0.27, 1.14],
		[0.52, 0.93]
	] as const)
		limb(c, [x * 0.8, 1.25, z], [x * 1.08, 0.02, z + 0.06], 0.075, dark, 1.3, 8);
	for (const s of [-1, 1]) {
		lump(c, [s * 0.28, 1.34, 0.5], [0.27, 0.23, 0.68], stone, 14);
		lump(c, [s * 0.46, 2.52, -0.05], [0.2, 0.22, 0.21], stone, 12);
		limb(c, [s * 0.52, 2.5, -0.03], [s * 0.62, 1.86, 0.05], 0.15, stone, 0.85, 12);
		lump(c, [s * 0.62, 1.86, 0.05], [0.14, 0.14, 0.14], stone, 12);
		limb(c, [s * 0.62, 1.86, 0.05], [s * 0.42, 1.6, 0.72], 0.13, stone, 0.7, 12);
		lump(c, [s * 0.41, 1.59, 0.76], [0.1, 0.08, 0.14], stone, 10);
		lump(c, [s * 0.27, 0.06, 1.24], [0.13, 0.09, 0.24], dark, 10);
	}
	lump(c, [0, 1.95, -0.32], [0.56, 0.95, 0.26], dark, 16);
	lump(c, [0, 3.02, 0], [0.18, 0.25, 0.21], stone, 16);
	lump(c, [0, 3.08, -0.07], [0.22, 0.24, 0.21], dark, 16);
	c.at(-0.98, 0.72, 0.42, -0.9, () => {
		wheel(c, [0, 0, 0], 0.68, 0.1, dark, 28);
		wheel(c, [0, 0, 0.07], 0.52, 0.06, stone, 28);
	});
}
