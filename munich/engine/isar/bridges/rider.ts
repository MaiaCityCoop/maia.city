// A rider of bronze, green with age: a heavy horse at a walk and a man in armour upright on it.
// The pose is by eye from a photograph taken from the lawn below; nothing of it is measured.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { limb, lump } from '../../landmarks/kit/ornament';
import { box, lathe, polygon, prism } from '../../landmarks/kit/shapes';
import { dim, type Skin, skin } from '../../landmarks/kit/skins';

const GREEN = skin('plain', 0x4d5f52);
const DARK = dim(GREEN, 0.7);

/** Upper and lower leg and the hoof, for a horse whose back is 1 high. */
function leg(c: Clay, hip: V3, knee: V3, foot: V3): void {
	limb(c, hip, knee, 0.085, GREEN, 0.6, 7);
	limb(c, knee, foot, 0.048, GREEN, 0.85, 6);
	lump(c, [foot[0] + 0.02, foot[1] + 0.02, foot[2]], [0.07, 0.05, 0.055], DARK, 7);
}

function horse(c: Clay): void {
	lump(c, [0, 0.86, 0], [0.62, 0.27, 0.24], GREEN, 12);
	lump(c, [-0.44, 0.9, 0], [0.3, 0.28, 0.25], GREEN, 12);
	lump(c, [0.42, 0.9, 0], [0.27, 0.3, 0.22], GREEN, 12);
	limb(c, [0.5, 0.98, 0], [0.82, 1.42, 0], 0.2, GREEN, 0.56, 9);
	limb(c, [0.78, 1.46, 0], [1.12, 1.24, 0], 0.115, GREEN, 0.62, 8);
	lump(c, [0.8, 1.45, 0], [0.13, 0.12, 0.09], GREEN, 8);
	for (const s of [-1, 1])
		limb(c, [0.76, 1.52, s * 0.05], [0.77, 1.66, s * 0.07], 0.03, GREEN, 0.2, 5);
	// The mane lies along the neck, the tail hangs almost to the ground.
	limb(c, [0.7, 1.48, 0], [0.36, 1.12, 0], 0.075, DARK, 1.2, 6);
	limb(c, [-0.7, 1, 0], [-0.86, 0.72, 0], 0.07, DARK, 1.3, 6);
	limb(c, [-0.86, 0.72, 0], [-0.84, 0.22, 0], 0.09, DARK, 0.3, 6);
	leg(c, [0.46, 0.76, 0.12], [0.66, 0.5, 0.12], [0.6, 0.2, 0.12]);
	leg(c, [0.44, 0.76, -0.12], [0.44, 0.42, -0.12], [0.42, 0.04, -0.12]);
	leg(c, [-0.48, 0.78, 0.13], [-0.4, 0.44, 0.13], [-0.5, 0.04, 0.13]);
	leg(c, [-0.5, 0.78, -0.13], [-0.62, 0.44, -0.13], [-0.74, 0.05, -0.13]);
}

const COAT: readonly V2[] = [
	[0.2, 0],
	[0.17, 0.16],
	[0.21, 0.42],
	[0.2, 0.54],
	[0.08, 0.62],
	[0.07, 0.7]
];

function man(c: Clay): void {
	c.at(-0.04, 1.08, 0, 0, () => lathe(c, COAT, GREEN, { sides: 10 }), [0.86, 1, 1]);
	lump(c, [-0.02, 1.86, 0], [0.09, 0.115, 0.085], GREEN, 9);
	lathe2(c, [-0.02, 1.9, 0]);
	for (const s of [-1, 1]) {
		limb(c, [0, 1.12, s * 0.14], [0.26, 0.92, s * 0.28], 0.09, GREEN, 0.8, 7);
		limb(c, [0.26, 0.92, s * 0.28], [0.2, 0.54, s * 0.29], 0.065, GREEN, 0.8, 6);
		lump(c, [0.26, 0.52, s * 0.29], [0.12, 0.04, 0.045], DARK, 6);
	}
	limb(c, [-0.02, 1.62, 0.2], [0.1, 1.38, 0.3], 0.058, GREEN, 0.9, 6);
	limb(c, [0.1, 1.38, 0.3], [0.36, 1.32, 0.12], 0.05, GREEN, 0.8, 6);
	limb(c, [-0.02, 1.62, -0.2], [0.02, 1.36, -0.34], 0.058, GREEN, 0.9, 6);
	limb(c, [0.02, 1.36, -0.34], [0.24, 1.42, -0.42], 0.05, GREEN, 0.8, 6);
	// The cloak falls over the horse's back.
	limb(c, [-0.14, 1.62, 0], [-0.5, 1.06, 0], 0.17, DARK, 1.35, 7);
}

/** The helmet with its low crest. */
function lathe2(c: Clay, [x, y, z]: V3): void {
	c.at(x, y, z, 0, () =>
		lathe(
			c,
			[
				[0.115, 0],
				[0.105, 0.06],
				[0.06, 0.12],
				[0, 0.15]
			],
			DARK,
			{ sides: 9 }
		)
	);
	box(c, [x - 0.02, y + 0.1, z], [0.16, 0.08, 0.025], DARK);
}

/** The whole rider, `high` metres from hoof to helmet, riding towards +x. */
export function rider(c: Clay, high: number): void {
	const size = high / 2.05;
	box(c, [0, 0, 0], [1.9 * size * 0.72, 0.12, 0.7 * size], DARK);
	c.at(
		0,
		0.1,
		0,
		0,
		() => {
			if (c.detail) {
				horse(c);
				man(c);
				return;
			}
			blockHorse(c, GREEN);
		},
		size * 0.92
	);
}

/** What is left of him on the skyline. */
function blockHorse(c: Clay, s: Skin): void {
	box(c, [0, 0.6, 0], [1.3, 0.5, 0.42], s);
	box(c, [0.86, 1.05, 0], [0.42, 0.45, 0.2], s);
	for (const x of [-0.5, 0.45]) box(c, [x, 0, 0], [0.16, 0.62, 0.34], s);
	prism(c, polygon(5, 0.22), 1, 2, s, { taper: 0.5 });
}
