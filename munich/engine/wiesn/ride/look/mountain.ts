// The painted front of the house of the Twelve Nights: a mountain at night, firs, a moon, and over
// the doors the mask of a wild man.
import { Matrix4 } from 'three';
import { Clay, type V2, type V3 } from '../../look/clay';
import { lampBand } from '../../look/dress';
import { HOUSE } from '../ghosts';

const { w: W, front: F, high: H, upper: U } = HOUSE;
const NIGHT = 0x1b1a2c;
/** The holes in the painted front: two doors below for the cars, one wide opening above. */
const hole = (x0: number, x1: number, y0: number, y1: number): V2[] => [
	[x0, y0],
	[x1, y0],
	[x1, y1 - 0.5],
	[(x0 + x1) / 2, y1],
	[x0, y1 - 0.5]
];
const HOLES = [
	hole(-11.9, -8.2, 0.1, 2.75),
	hole(8.4, 12, 0.1, 2.75),
	hole(-7.7, -4.3, U + 0.1, U + 2.6),
	hole(8, 11.4, U + 0.1, U + 2.6)
];

/** The mountain behind the house, and the snow on three of its tops. */
const PEAKS: V2[] = [
	[-W, H - 0.4],
	[-W, H + 1.6],
	[-11, H + 3.4],
	[-9.2, H + 1.8],
	[-6.6, H + 4.4],
	[-4.2, H + 2.4],
	[0, H + 5.2],
	[4.4, H + 2.2],
	[7, H + 4],
	[9.4, H + 1.6],
	[11.6, H + 3],
	[W, H + 1.2],
	[W, H - 0.4]
];
const SNOW: V2[][] = [
	[
		[-7.5, H + 3.5],
		[-6.6, H + 4.4],
		[-5.6, H + 3.6],
		[-6.2, H + 3.2],
		[-6.8, H + 3.6]
	],
	[
		[-1.7, H + 4],
		[0, H + 5.2],
		[1.5, H + 4.2],
		[0.6, H + 3.6],
		[-0.4, H + 4.1]
	],
	[
		[6.1, H + 3.4],
		[7, H + 4],
		[7.9, H + 3.1],
		[7.2, H + 2.9]
	]
];
/** Firs before the painted wall, but none before a door. */
function firs(c: Clay): void {
	for (let k = 0; k < 15; k++) {
		const x = -W + 0.7 + k * 1.96;
		if ([-10, -6, 9.7, 10.2].some((h) => Math.abs(x - h) < 2.3)) continue;
		const h = 2.1 + ((k * 7) % 5) * 0.34;
		for (let j = 0; j < 4; j++)
			c.of(j % 2 ? 0x1f3a2e : 0x264a38).plate(
				[
					[x - 0.95 + j * 0.2, 0.5 + j * h * 0.22],
					[x + 0.95 - j * 0.2, 0.5 + j * h * 0.22],
					[x, 0.5 + (j + 1.7) * h * 0.22]
				],
				F + 0.15 + j * 0.012,
				0
			);
	}
}

export function facade(): Clay {
	const c = new Clay();
	c.of(NIGHT).plate(
		[
			[-W, 0],
			[W, 0],
			[W, H + 0.6],
			[-W, H + 0.6]
		],
		F + 0.12,
		0.14,
		HOLES
	);
	c.of(0x34405e).plate(PEAKS, F + 0.02, 0.1);
	// Boards from behind: who sits in a car inside sees the light only through the holes.
	const turned = (ring: readonly V2[]) => ring.map(([x, y]): V2 => [-x, y]);
	const back = new Clay().of(0x100f16, 'planks').plate(
		[
			[-W, 0],
			[W, 0],
			[W, H + 0.6],
			[-W, H + 0.6]
		],
		0.03 - F,
		0,
		HOLES.map(turned)
	);
	back.of(0x4a3a2c, 'planks').plate(turned(PEAKS), 0.09 - F, 0);
	c.join(back, new Matrix4().makeRotationY(Math.PI));
	for (const s of SNOW) c.of(0xcfd8e6).plate(s, F + 0.04, 0);
	const moon = Array.from(
		{ length: 24 },
		(_, i): V2 => [
			9.2 + Math.cos((i / 24) * 6.2832) * 1.15,
			H + 4.4 + Math.sin((i / 24) * 6.2832) * 1.15
		]
	);
	c.of(0xffe9b8, 'glow').plate(moon, F + 0.01, 0.08);
	firs(c);
	lampBand(
		c,
		[
			[-W, H + 0.45],
			[W, H + 0.45]
		],
		F + 0.2,
		0x7a2a1c,
		0xff8a3c
	);
	mask(c);
	for (const ring of HOLES)
		lampBand(c, [ring[0]!, ring[4]!, ring[3]!, ring[2]!, ring[1]!], F + 0.17, 0x4a1a14, 0xff5a28);
	return c;
}
/** The wild man of the winter nights: horns, fur, teeth and eyes that glow. */
function mask(c: Clay): void {
	const [x, y, z] = [1.8, H + 1.1, F + 0.1];
	const fur = Array.from({ length: 48 }, (_, i): V2 => {
		const a = (i / 48) * 6.2832;
		const r = (i % 2 ? 1.95 : 2.5) * (1 + 0.1 * Math.sin(i * 3.7));
		return [x + Math.cos(a) * r, y + Math.sin(a) * r * 1.04];
	});
	c.of(0x2e2119).plate(fur, z + 0.12, 0.12);
	const face: V2[] = [
		[-1.2, 0.9],
		[-1.4, 0.1],
		[-1, -1],
		[-0.4, -1.7],
		[0.4, -1.7],
		[1, -1],
		[1.4, 0.1],
		[1.2, 0.9],
		[0.5, 1.4],
		[-0.5, 1.4]
	].map(([u, v]): V2 => [x + u!, y + v!]);
	c.of(0x6e3a24, 'wood').plate(face, z + 0.4, 0.3);
	c.of(0x7d4429, 'wood').plate(
		[
			[x - 0.26, y + 0.35],
			[x + 0.26, y + 0.35],
			[x + 0.42, y - 0.55],
			[x, y - 0.75],
			[x - 0.42, y - 0.55]
		],
		z + 0.66,
		0.26
	);
	for (const s of [-1, 1]) half(c, s, [x, y, z]);
	mouth(c, [x, y, z]);
}
/** One half of the mask: horn, eye, brow and tusk. */
function half(c: Clay, s: number, [x, y, z]: V3): void {
	const horn = Array.from({ length: 9 }, (_, i): V3 => {
		const t = i / 8;
		return [
			x + s * (0.8 + 1.7 * Math.sin(t * 2.1)),
			y + 1 + 2.1 * t - 0.5 * t * t,
			z + 0.2 + 0.5 * Math.sin(t * 3)
		];
	});
	c.of(0x9c8768, 'wood').tube(
		horn,
		horn.map((_, i) => 0.3 * (1 - i / 8.6)),
		10
	);
	c.of(0xffb02c, 'glow').turned(
		[x + s * 0.58, y + 0.26, z + 0.36],
		[
			[0.02, 0],
			[0.24, 0.05],
			[0.24, 0.16],
			[0.02, 0.24]
		],
		12
	);
	c.of(0x241610).tube(
		[
			[x + s * 0.2, y + 0.62, z + 0.46],
			[x + s * 0.95, y + 0.86, z + 0.44]
		],
		0.12,
		6
	);
	c.of(0xe9e2cc).tube(
		[
			[x + s * 0.46, y - 1.0, z + 0.44],
			[x + s * 0.62, y - 0.42, z + 0.6]
		],
		[0.1, 0.02],
		8
	);
}
function mouth(c: Clay, [x, y, z]: V3): void {
	c.of(0x140c0a).plate(
		[
			[x - 0.8, y - 0.9],
			[x + 0.8, y - 0.9],
			[x + 0.4, y - 1.4],
			[x - 0.4, y - 1.4]
		],
		z + 0.42,
		0
	);
	for (let k = 0; k < 7; k++)
		c.of(0xe9e2cc).plate(
			[
				[x - 0.7 + k * 0.2, y - 0.9],
				[x - 0.52 + k * 0.2, y - 0.9],
				[x - 0.61 + k * 0.2, y - 1.12]
			],
			z + 0.44,
			0
		);
}
