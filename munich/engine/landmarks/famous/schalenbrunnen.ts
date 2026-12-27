// The two bowl fountains before the university, 1842-1844 by Gärtner after those on St Peter's
// square: an eight-sided basin of granite ten metres wide, and in it a column of cast iron,
// 8.2 m high, with two bowls one above the other.
import type { Clay, V2, V3 } from '../kit/clay';
import { cap, grow, lathe, moulding, polygon } from '../kit/shapes';
import { dim, PANES, skin } from '../kit/skins';
import type { Famous } from '.';
import { universitaet } from './universitaet';

const GRANITE = skin('ashlar', 0xa9a59b);
const IRON = skin('plain', 0x6d7a6a);
const FOAM = skin('plain', 0xd7e0e2);
const WATER = { ...PANES, tint: [0.0004, 0.0006, 0.0008] as const };

const PLACES: V2[] = [
	[407, -1475.4],
	[459.4, -1459.7]
];

/** The basin: two steps, a rim one can sit on, and the water a hand below it. */
function basin(c: Clay): void {
	const wide = polygon(8, 5.35, Math.PI / 8);
	moulding(
		c,
		wide,
		0,
		[
			// A ring of slabs around it, level with the paving of the square.
			[1.3, -0.6],
			[1.3, 0.03],
			[0.35, 0.05],
			[0.35, 0.16],
			[0, 0.16],
			[0, 0.3],
			[-0.12, 0.42],
			[-0.12, 0.84],
			[0.06, 0.95],
			[0.06, 1.1],
			[-0.5, 1.1],
			[-0.5, 0.5]
		],
		GRANITE
	);
	const pool = grow(wide, -0.45);
	const clear = pool.map(([x, z]): V2 => [0.66 + x * 0.008, 0.52 + z * 0.008]);
	c.flat(
		pool.map(([x, z]): V3 => [x, 0.86, z]),
		WATER,
		{ uv: clear }
	);
}

const COLUMN: V2[] = [
	[1.25, 0.6],
	[1.25, 1.35],
	[0.95, 1.5],
	[0.8, 1.75],
	[0.5, 2.1],
	[0.42, 2.9],
	[0.62, 3.25],
	[0.7, 3.6],
	[2.2, 4.05],
	[2.62, 4.45],
	[2.7, 4.62],
	[2.55, 4.62],
	[2.1, 4.3],
	[0.55, 4.2],
	[0.42, 4.5],
	[0.3, 5.1],
	[0.28, 5.7],
	[0.42, 5.95],
	[0.5, 6.15],
	[1.15, 6.4],
	[1.42, 6.68],
	[1.47, 6.8],
	[1.36, 6.8],
	[1.05, 6.6],
	[0.3, 6.55],
	[0.22, 6.9],
	[0.3, 7.2],
	[0.16, 7.5],
	[0.2, 7.75],
	[0, 8]
];

/** Water running over a bowl's edge: threads of uneven length and strength, none like the next. */
function threads(c: Clay, r: number, y0: number, y1: number, n: number): void {
	for (let i = 0; i < n; i++) {
		const chance = Math.abs(Math.sin(i * 91.7 + r * 13.1) * 43758.5) % 1;
		if (chance < 0.25) continue;
		const a = ((i + chance * 0.6) / n) * Math.PI * 2;
		const [w, out] = [0.012 + 0.03 * chance, r + 0.16 + 0.1 * chance];
		const at = (q: number, y: number, s: number): V3 => [
			Math.cos(a) * q - Math.sin(a) * w * s,
			y,
			Math.sin(a) * q + Math.cos(a) * w * s
		];
		const mid = (y0 * 2 + y1) / 3;
		c.flat([at(r, y0, 1), at(out, mid, 1), at(out, mid, -1), at(r, y0, -1)].reverse(), FOAM);
		c.flat(
			[
				at(out, mid, 1),
				at(out + 0.08, y1, 0.5),
				at(out + 0.08, y1, -0.5),
				at(out, mid, -1)
			].reverse(),
			dim(FOAM, 0.9)
		);
	}
}

function fountain(c: Clay): void {
	basin(c);
	// From far away only the points that make its outline.
	const far = [0, 3, 5, 7, 10, 12, 16, 20, 22, 29].map((i) => COLUMN[i]!);
	lathe(c, c.detail ? COLUMN : far, IRON, { sides: c.detail ? 28 : 7 });
	const disc = (r: number, y: number) =>
		cap(c, polygon(c.detail ? 24 : 7, r), y, { ...IRON, tint: [0.08, 0.1, 0.1] });
	disc(2.45, 4.55);
	disc(1.3, 6.74);
	if (!c.detail) return;
	threads(c, 2.7, 4.6, 0.88, 64);
	threads(c, 1.47, 6.78, 4.56, 34);
	const jet: V2[] = [
		[0.05, 7.95],
		[0.045, 8.5],
		[0.1, 8.7],
		[0, 8.8]
	];
	lathe(c, jet, FOAM, { sides: 5 });
}

export const schalenbrunnen: Famous = {
	model: {
		name: 'Schalenbrunnen',
		at: [433.2, -1467.6],
		reach: 34,
		near: 60,
		make(c, ground) {
			for (const [x, z] of PLACES) {
				const y = ground(x, z);
				c.flood = { ground: y, reach: 20, level: 0.8 };
				c.at(x, y, z, 0.304, () => fountain(c));
			}
		}
	},
	// They stand free on the square, so they take no house from the map: the university's own patch.
	patch: universitaet.patch
};
