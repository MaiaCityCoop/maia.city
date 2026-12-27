// The booths between the tents: almonds, gingerbread hearts, fish on sticks, shooting galleries.
// Each looks along +z, its counter at nought, an awning over whoever stands before it.
import { Clay, type V3 } from '../look/clay';
import { garland, lampBand } from '../look/dress';
import { GOODS, pale, signOf } from '../look/signs';

type Sort = {
	wall: number;
	trim: number;
	/** What hangs and lies there, see goodsOf in skin.glsl.ts: hearts, bottles, soft toys, cones. */
	goods: 0 | 1 | 2 | 3;
	awning: number;
	deep: number;
};
const SORTS: readonly Sort[] = [
	{ wall: 0xa5281f, trim: 0xe9c25c, goods: 3, awning: 0xb8261c, deep: 3.4 },
	{ wall: 0x7a3b20, trim: 0xf0e2bd, goods: 0, awning: 0xc43a2a, deep: 3 },
	{ wall: 0x2f6190, trim: 0xf2ecd9, goods: 1, awning: 0x2464a4, deep: 4 },
	{ wall: 0x5a3a22, trim: 0xd8b45a, goods: 1, awning: 0x2f7040, deep: 4 },
	{ wall: 0xd989a4, trim: 0xf6eedd, goods: 3, awning: 0xcf5f86, deep: 3 },
	{ wall: 0x2e5a38, trim: 0xe7cf83, goods: 2, awning: 0x2e6a3c, deep: 4 },
	{ wall: 0xdab35a, trim: 0x6b2a1d, goods: 3, awning: 0xa8301f, deep: 3 },
	{ wall: 0x8c5a30, trim: 0xefe5cb, goods: 1, awning: 0xd18a1e, deep: 3.6 },
	{ wall: 0x33508a, trim: 0xf0c542, goods: 2, awning: 0xd9a31c, deep: 4 }
];
export const HIGH = 3;
/** Metres from its counter to its back wall. */
export const deepOf = (kind: number): number => SORTS[kind % SORTS.length]!.deep;

/** The awning: a slope of striped cloth with a scalloped edge that hangs down in front. */
function awning(c: Clay, long: number, hue: number, fine: boolean): void {
	const [w, y0, y1, z] = [long / 2 + 0.15, HIGH + 0.1, HIGH - 0.45, 1.75];
	c.of(hue, 'stripes').pane([-w, y1, z], [w, y1, z], [w, y0, 0], [-w, y0, 0], [0, 0], [w * 2, 1.9]);
	c.pane(
		[w, y1 - 0.02, z],
		[-w, y1 - 0.02, z],
		[-w, y0 - 0.02, 0],
		[w, y0 - 0.02, 0],
		[w * 2, 0],
		[-w * 2, 1.9]
	);
	const n = Math.round((w * 2) / 0.31);
	for (let i = 0; i < n; i++) {
		const [a, b] = [-w + (i / n) * w * 2, -w + ((i + 1) / n) * w * 2];
		const four: [V3, V3, V3, V3] = [
			[a + 0.05, y1 - 0.34, z],
			[b - 0.05, y1 - 0.34, z],
			[b, y1, z],
			[a, y1, z]
		];
		const [u, wide] = [((i + 0.02) / n) * w * 2, ((w * 2) / n) * 0.96];
		c.pane(...four, [u, 0], [wide, 0.3]);
	}
	if (!fine) return;
	c.of(0xe8e4d8, 'metal');
	for (const side of [-1, 1])
		c.tube(
			[
				[side * w, y1 - 0.02, z],
				[side * w, HIGH - 0.9, 0.03]
			],
			0.02,
			4
		);
}

/** What lies on the counter and hangs over it. */
function wares(c: Clay, long: number, { goods }: Sort): void {
	c.of(0, 'goods');
	// The kind of the goods is told in the paint's green, straight and not as a colour.
	c.tint = [0.35, goods / 4 + 0.06, 0];
	const w = long / 2 - 0.25;
	c.pane(
		[-w, 1.15, -1.5],
		[w, 1.15, -1.5],
		[w, 2.7, -1.5],
		[-w, 2.7, -1.5],
		[0.3, 0.1],
		[w * 2, 1.55]
	);
	// Rows that hang down from a pole behind the edge of the awning.
	const low = goods === 0 ? 1.95 : 2.2;
	c.pane(
		[-w, low, 0.1],
		[w, low, 0.1],
		[w, 2.62, 0.1],
		[-w, 2.62, 0.1],
		[3.1, 0],
		[w * 2, 2.62 - low]
	);
	if (goods === 3)
		for (let x = -w + 0.4; x < w - 0.2; x += 0.62) {
			c.of(0x542610, 'rust').turned(
				[x, 1.12, -0.2],
				[
					[0.26, 0],
					[0.22, 0.09],
					[0.02, 0.17]
				],
				8
			);
			c.of(0xc9a24a, 'metal').turned(
				[x, 1.08, -0.2],
				[
					[0.2, 0],
					[0.29, 0.06]
				],
				8
			);
		}
	else
		for (let x = -w + 0.3; x < w - 0.2; x += 0.55) {
			c.of(goods === 0 ? 0x4a2412 : goods === 1 ? 0xd8c48c : 0x9a5a34);
			c.box([x, 1.17, -0.25], [0.34, 0.12, 0.34]);
		}
}

export function booth(kind: number, long: number, fine: boolean): Clay {
	const s = SORTS[kind % SORTS.length]!;
	const c = new Clay();
	const [w, d] = [long / 2, s.deep];
	const back: V3 = [0, HIGH / 2, -d];
	c.of(s.wall, 'planks').box(back, [long, HIGH, 0.1]);
	for (const side of [-1, 1]) {
		c.of(s.wall, 'planks').box([side * w, HIGH / 2, -d / 2], [0.1, HIGH, d]);
		c.of(s.trim).box([side * (w - 0.02), HIGH / 2, 0.02], [0.2, HIGH, 0.16]);
	}
	// The counter with its painted panels.
	c.of(s.wall).box([0, 0.52, -0.15], [long, 1.04, 0.5]);
	c.of(s.wall, 'ornament').pane(
		[-w, 0.08, 0.12],
		[w, 0.08, 0.12],
		[w, 1, 0.12],
		[-w, 1, 0.12],
		[0, 0.14],
		[Math.round(long / 1.3) * 1.3, 1.3]
	);
	c.of(s.trim, 'wood').box([0, 1.07, -0.12], [long + 0.1, 0.07, 0.7]);
	// The inside, bright by lamps under the roof.
	c.of(0xffdfb0, 'glow').tint = [0.55, 0.4, 0.22];
	c.quad([-w, HIGH - 0.06, -d], [w, HIGH - 0.06, -d], [w, HIGH - 0.06, 0], [-w, HIGH - 0.06, 0]);
	c.of(0x4d4a44, 'metal').box([0, HIGH + 0.06, -d / 2], [long + 0.3, 0.12, d + 0.3]);
	wares(c, long, s);
	awning(c, long, s.awning, fine);
	// The board over the awning, its ends cut round.
	const { at, size } = signOf(GOODS[kind % GOODS.length]!);
	const [bw, b0, b1] = [Math.min(w, 3.6), HIGH + 0.2, HIGH + 1.35];
	c.of(s.wall).plate(
		[
			[-w, HIGH],
			[w, HIGH],
			[w, b0 + 0.5],
			[bw * 0.92, b1],
			[-bw * 0.92, b1],
			[-w, b0 + 0.5]
		],
		0.12,
		0.12
	);
	c.of(pale(s.wall) ? 0x5a1f16 : s.wall, 'sign').pane(
		[-bw * 0.88, b0 + 0.12, 0.15],
		[bw * 0.88, b0 + 0.12, 0.15],
		[bw * 0.88, b1 - 0.16, 0.15],
		[-bw * 0.88, b1 - 0.16, 0.15],
		[at[0] + size[0] * 0.12, at[1]],
		[size[0] * 0.76, size[1]]
	);
	lampBand(
		c,
		[
			[-w, b0 + 0.45],
			[-bw * 0.92, b1],
			[bw * 0.92, b1],
			[w, b0 + 0.45]
		],
		0.16,
		s.trim
	);
	if (!fine) return c;
	lampBand(
		c,
		[
			[-w, HIGH + 0.12],
			[w, HIGH + 0.12]
		],
		0.2,
		s.trim,
		0xffb14a
	);
	if (kind % 3 !== 2) garland(c, [-w, 2.86], [w, 2.86], 0.2, Math.round(long / 1.6), 0.28, 0.1);
	return c;
}

/** The same from the other end of the street: colours in the right places, thirty triangles. */
export function farBooth(kind: number, long: number): Clay {
	const s = SORTS[kind % SORTS.length]!;
	const c = new Clay();
	const [w, d, top] = [long / 2, s.deep, HIGH + 1.1];
	c.of(s.wall, 'planks').box([0, HIGH / 2, -d / 2 - 0.2], [long, HIGH, d - 0.4]);
	c.of(0x4d4a44, 'metal').quad(
		[-w, HIGH + 0.1, 0],
		[w, HIGH + 0.1, 0],
		[w, HIGH + 0.1, -d],
		[-w, HIGH + 0.1, -d]
	);
	c.of(s.wall).quad([-w, 0, 0.1], [w, 0, 0.1], [w, 1.05, 0.1], [-w, 1.05, 0.1]);
	c.of(0, 'goods').tint = [0.35, s.goods / 4 + 0.06, 0];
	c.quad([-w, 1.05, -0.3], [w, 1.05, -0.3], [w, 2.6, -0.3], [-w, 2.6, -0.3]);
	c.of(s.awning, 'stripes').leaf(
		[-w, HIGH - 0.6, 1.75],
		[w, HIGH - 0.6, 1.75],
		[w, HIGH + 0.1, 0],
		[-w, HIGH + 0.1, 0]
	);
	c.of(s.wall).leaf([-w, HIGH, 0.1], [w, HIGH, 0.1], [w * 0.9, top, 0.1], [-w * 0.9, top, 0.1]);
	c.of(0, 'bulbs').quad(
		[-w * 0.9, top - 0.2, 0.13],
		[w * 0.9, top - 0.2, 0.13],
		[w * 0.9, top, 0.13],
		[-w * 0.9, top, 0.13]
	);
	return c;
}
