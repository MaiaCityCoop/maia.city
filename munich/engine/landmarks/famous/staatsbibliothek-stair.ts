// The way into the State Library: three doors, the great stair before them, and on its wall the
// four Greeks people call the four Holy Three Kings.
import type { Clay, V2, V3 } from '../kit/clay';
import { box, cornice, ledge, moulding, rectangle } from '../kit/shapes';
import { PANES, skin } from '../kit/skins';
import { bracket } from './kit-lamps';
import { thinker } from './kit-loft';
import { consoles, leaves, pierced, rank } from './kit-ludwig';

const STONE = skin('ashlar', 0xc9bda2);
const TRIM = skin('plain', 0xcfc4ab);
const GLASS = { ...PANES, tint: [0.42, 0.26, 0.1] as const };
const DOOR = skin('planks', 0x80624a);
const FIGURE = skin('plain', 0xc3baa7);

const foot: V2[] = [
	[0.12, 0],
	[0.12, 1.25],
	[0, 1.4]
];

/** The sloping wall beside the steps, on the side of the street. */
function cheek(c: Clay, s: number): void {
	const [z0, z1, x0, x1] = [OUT - 0.35, OUT + 0.05, 9.9, HALF + 0.35];
	const [y0, y1] = [UP + 1, 0.95];
	const side = (z: number, turned: boolean) => {
		const ring: V3[] = [
			[s * x0, -1, z],
			[s * x1, -1, z],
			[s * x1, y1, z],
			[s * x0, y0, z]
		];
		c.flat(turned ? ring.reverse() : ring, STONE);
	};
	side(z1, s < 0);
	side(z0, s > 0);
	const lid = (dy: number, out: number): V3[] => [
		[s * x0, y0 + dy, z1 + out],
		[s * (x1 + out), y1 + dy, z1 + out],
		[s * (x1 + out), y1 + dy, z0 - out],
		[s * x0, y0 + dy, z0 - out]
	];
	const [low, high] = [lid(0, 0.06), lid(0.14, 0.06)];
	const face = (ring: V3[], skin = TRIM) => c.flat(s > 0 ? ring : ring.reverse(), skin);
	face(high);
	for (let i = 0; i < 3; i++) face([low[i]!, low[i + 1]!, high[i + 1]!, high[i]!]);
	face(
		[
			[s * x1, -1, z1],
			[s * x1, -1, z0],
			[s * x1, y1, z0],
			[s * x1, y1, z1]
		],
		STONE
	);
}

/** The landing's height, how far it stands out, and half its length. */
const [UP, OUT, HALF] = [2.3, 3.5, 14];

export function stair(c: Clay): void {
	const doors = rank(3, -9.12, 9.12, { y: UP, w: 2.9, h: 5.2 });
	pierced(c, [-9.12, -0.5, 9.12, 8.6], doors, STONE, {
		glass: DOOR,
		deep: 0.9,
		n: 14,
		rings: [
			{ wide: 0.3, proud: 0.22, skin: TRIM },
			{ wide: 0.5, proud: 0.1, skin: STONE, other: TRIM }
		]
	});
	for (const o of doors) leaves(c, o, -0.9, DOOR, GLASS);
	for (const x of [-9.12, -3.04, 3.04, 9.12]) bracket(c, [x * 0.985, UP + 2.9, 0.02], 1.3);
	box(c, [0, -1, OUT / 2], [18, UP + 1, OUT], STONE, 'n down');
	const n = c.detail ? 14 : 2;
	for (const s of [1, -1])
		for (let i = 0; i < n; i++) {
			const h = (UP * (i + 1)) / (n + 1);
			const x = HALF - ((HALF - 9) * (i + 0.5)) / n;
			box(c, [s * x, -1, OUT / 2], [(HALF - 9) / n, 1 + h, OUT], STONE, 'n down');
		}
	box(c, [0, -1, OUT - 0.15], [HALF * 2 - 8, UP + 2, 0.4], STONE, 'down');
	for (const s of [1, -1]) cheek(c, s);
	if (c.detail) consoles(c, [-8, 8], 7.6, [0.3, 0.5, 0.5], 1.6, TRIM);
	moulding(
		c,
		[
			[-9.1, 0],
			[9.1, 0]
		],
		8.1,
		cornice(0.5, 0.6),
		TRIM,
		false
	);
	[-9.12, -3.04, 3.04, 9.12].forEach((x, i) => {
		box(c, [x, -1, OUT - 0.8], [2, UP + 2.3, 1.9], STONE, 'down');
		const edge = rectangle(2, 1.9, x, OUT - 0.8);
		if (c.detail) {
			moulding(c, edge, UP + 1, ledge(0.12, 0.3), TRIM);
			moulding(c, edge, -1, foot, TRIM);
		}
		thinker(c, [x, UP + 1.3, OUT - 0.95], 2.6, FIGURE, i as 0 | 1 | 2 | 3);
	});
}
