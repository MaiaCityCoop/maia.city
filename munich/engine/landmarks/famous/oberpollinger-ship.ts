// The two merchant ships on the outer gables of the Oberpollinger, from the photographs: a round
// brown hull with green castles at bow and stern, three masts, slanting yards, one sail, and flags.
import type { Clay, V2, V3 } from '../kit/clay';
import { limb, lump } from '../kit/ornament';
import { box, lathe } from '../kit/shapes';
import { dim, type Skin, skin } from '../kit/skins';

const GREEN = skin('copper', 0x86b39f);
const HULL = skin('plain', 0x4b4638);
const BLOCK = skin('plain', 0x54584f);

/** Cuts through the hull from bow to stern: along, rail, wale, keel, half its width. */
const CUTS: readonly (readonly [number, number, number, number, number])[] = [
	[-1.5, 0.98, 0.72, 0.6, 0.05],
	[-1.22, 0.92, 0.55, 0.28, 0.28],
	[-0.72, 0.82, 0.46, 0.04, 0.42],
	[-0.66, 0.66, 0.44, 0.03, 0.43],
	[0.1, 0.62, 0.42, 0, 0.47],
	[0.72, 0.7, 0.46, 0.04, 0.44],
	[0.76, 0.95, 0.47, 0.05, 0.43],
	[1.18, 1.08, 0.56, 0.2, 0.38],
	[1.42, 1.16, 0.66, 0.36, 0.3]
];

function hull(c: Clay): void {
	for (let i = 0; i + 1 < CUTS.length; i++) {
		const [[ax, ar, aw, ak, ah], [bx, br, bw, bk, bh]] = [CUTS[i]!, CUTS[i + 1]!];
		for (const s of [1, -1]) {
			const lay = (tone: Skin, ...p: V3[]) => c.flat(s > 0 ? p : p.reverse(), tone);
			const [p, q] = [s * ah, s * bh];
			lay(
				HULL,
				[ax, ak, 0],
				[bx, bk, 0],
				[bx, (bk + bw) / 2, q * 0.82],
				[ax, (ak + aw) / 2, p * 0.82]
			);
			lay(
				HULL,
				[ax, (ak + aw) / 2, p * 0.82],
				[bx, (bk + bw) / 2, q * 0.82],
				[bx, bw, q],
				[ax, aw, p]
			);
			lay(GREEN, [ax, aw, p * 1.06], [bx, bw, q * 1.06], [bx, br, q * 0.98], [ax, ar, p * 0.98]);
			lay(
				dim(GREEN, 0.6),
				[bx, br, q * 0.9],
				[bx, br - 0.25, q * 0.9],
				[ax, ar - 0.25, p * 0.9],
				[ax, ar, p * 0.9]
			);
		}
		const [u, v] = [ar - 0.14, br - 0.14];
		c.flat(
			[
				[ax, u, ah],
				[bx, v, bh],
				[bx, v, -bh],
				[ax, u, -ah]
			],
			dim(HULL, 0.7)
		);
	}
	const [x, r, , k, h] = CUTS.at(-1)!;
	c.flat(
		[
			[x, k, 0],
			[x, r - 0.3, -h],
			[x, r, -h],
			[x, r, h],
			[x, r - 0.3, h]
		],
		GREEN
	);
	lump(c, [1.4, 1.28, 0], [0.2, 0.16, 0.26], GREEN, 6);
	limb(c, [1.45, 0.75, 0], [1.6, 0.2, 0], 0.09, GREEN, 0.9, 4);
}

/** A swallow-tailed flag that blows to the west, seen from both sides. */
function flag(c: Clay, [x, y, z]: V3, l: number): void {
	const p: V3[] = [
		[x, y - l * 0.42, z],
		[x, y, z],
		[x - l, y + l * 0.1, z + l * 0.16],
		[x - l * 0.72, y - l * 0.16, z + l * 0.1],
		[x - l, y - l * 0.36, z + l * 0.16]
	];
	const cuts = [
		[0, 1, 3],
		[1, 2, 3],
		[0, 3, 4]
	];
	c.flat(
		[...p].reverse(),
		GREEN,
		{},
		cuts.map((t) => t.map((i) => 4 - i).reverse())
	);
	c.flat(p, dim(GREEN, 0.85), {}, cuts);
	c.flat(
		[...p].reverse(),
		dim(GREEN, 0.95),
		{},
		cuts.map((t) => t.map((i) => 4 - i))
	);
}

function rigging(c: Clay): void {
	const masts = [
		[-0.78, 2.35],
		[0.02, 3],
		[0.82, 2.45]
	] as const;
	const thin = c.detail ? 5 : 3;
	for (const [x, high] of masts) {
		limb(c, [x, 0.55, 0], [x, high, 0], 0.075, GREEN, 0.55, thin);
		flag(c, [x, high, 0], x ? 0.55 : 0.75);
		// The yard hangs aslant and is turned to the street: from below it is a dark stroke.
		const [half, y] = [x ? 0.4 : 0.6, high - (x ? 0.62 : 0.85)];
		limb(
			c,
			[x - half, y - half * 0.55, 0.16],
			[x + half, y + half * 0.55, 0.05],
			0.055,
			HULL,
			1,
			thin
		);
		if (c.detail && !x) lathe(c, basket(x, high - 0.36), GREEN, { sides: 7 });
	}
	limb(c, [-1.42, 0.9, 0], [-1.95, 1.3, 0], 0.055, GREEN, 0.8, thin);
	limb(c, [-1.95, 1.3, 0], [-1.98, 1.75, 0], 0.035, GREEN, 0.8, thin);
	flag(c, [-1.98, 1.9, 0], 0.55);
	const sail: V3[] = [
		[-0.95, 0.95, 0.1],
		[-0.42, 1.05, 0.2],
		[-0.72, 1.78, 0.08],
		[-0.92, 1.62, 0.05]
	];
	c.flat(sail, dim(HULL, 0.9));
	c.flat([...sail].reverse(), dim(HULL, 0.8));
	if (!c.detail) return;
	const ropes: [V2, V2][] = [
		[
			[-1.9, 1.3],
			[-0.78, 2.1]
		],
		[
			[-1.35, 0.95],
			[-0.78, 1.75]
		],
		[
			[-0.78, 2.2],
			[0.02, 1.7]
		],
		[
			[0.02, 2.6],
			[0.82, 1.7]
		],
		[
			[0.82, 2.2],
			[1.4, 1.15]
		],
		[
			[0.82, 1.8],
			[1.2, 1.1]
		],
		[
			[0.02, 2.2],
			[0.5, 0.7]
		],
		[
			[0.02, 2.2],
			[-0.45, 0.7]
		]
	];
	for (const [[a, p], [b, q]] of ropes)
		for (const s of [0.05, 0.25]) limb(c, [a, p, a < -1.5 ? 0 : s], [b, q, 0], 0.013, HULL, 1, 3);
}
/** The lookout under the top of the main mast. */
const basket = (x: number, y: number): V2[] =>
	[
		[0.05, 0],
		[0.13, 0.05],
		[0.15, 0.2],
		[0.06, 0.2]
	].map(([r, h]): V2 => [r! + x * 0, y + h!]);

/** A ship on its block of copper, a little over three metres long, its bow to the west. */
export function ship(c: Clay, [x, y, z]: V3): void {
	box(c, [x, y - 0.9, z], [0.75, 1.25, 0.75], dim(BLOCK, 0.85));
	box(c, [x, y + 0.35, z], [1.05, 0.14, 0.95], BLOCK, 'none');
	if (c.detail)
		for (const s of [-1, 1]) lump(c, [x + s * 0.5, y + 0.55, z], [0.2, 0.14, 0.42], BLOCK, 7);
	c.at(
		x,
		y + 0.55,
		z,
		0,
		() => {
			hull(c);
			rigging(c);
		},
		1.25
	);
}
