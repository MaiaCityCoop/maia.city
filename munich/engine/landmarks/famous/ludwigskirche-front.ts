// The front of the Ludwigskirche: three arches into the porch, Christ and the four evangelists in
// a row of niches, the rose, Peter and Paul on the gable; and the low arcades left and right.
import type { Clay, V2, V3 } from '../kit/clay';
import { finial } from '../kit/ornament';
import { sheet } from '../kit/openings';
import { box, cap, cornice, ledge, moulding } from '../kit/shapes';
import { dim, skin } from '../kit/skins';
import { hanging } from './kit-lamps';
import { statue } from './kit-statue';
import { type Bow, leaves, lisene, pierced, plane, rank, roundels } from './kit-ludwig';

const STONE = skin('plaster', 0xddd6c6);
const FOOT = skin('ashlar', 0xe2dbcc);
const DOOR = skin('planks', 0x9e7c58);
const TRIM = skin('plain', 0xe0dacb);
// Limewash: a cool white, since the warm light of the street is all that reaches a hall.
const SHADE = skin('plaster', 0xe6e6e7);
const FIGURE = skin('plain', 0xd2cbbc);
const SHEET = skin('copper', 0xa9afa9);
const GLASS = skin('lead', 0xb98a4a);

const line = (x0: number, x1: number): V2[] => [
	[x0, 0],
	[x1, 0]
];

/** The base every wall of the front stands on. */
export const PLINTH: V2[] = [
	[0.16, -1.5],
	[0.16, 0.75],
	[0, 0.95]
];

function porch(c: Clay): void {
	const arches = rank(3, -7.6, 7.6, { y: 0.6, w: 3.9, h: 8.4 });
	box(c, [0, -1.5, -0.6], [16.8, 2.1, 1.2], TRIM, 'n down');
	const rings = [
		{ wide: 0.4, proud: 0.3, skin: TRIM },
		{ wide: 0.45, proud: 0.14, skin: FOOT }
	];
	pierced(c, [-8.4, -1.5, 8.4, 11], arches, FOOT, { open: true, deep: 1.2, n: 14, rings });
	const doors = rank(3, -7.6, 7.6, { y: 0.6, w: 2.6, h: 6 });
	c.at(0, 0, -5, 0, () => {
		pierced(c, [-8.4, 0, 8.4, 11], doors, SHADE, {
			...{ glass: DOOR, deep: 0.5, rings: [{ wide: 0.4, proud: 0.12, skin: TRIM }] }
		});
		for (const o of doors) {
			leaves(c, o, -0.5, DOOR, GLASS);
			hanging(c, [o.x, 5.6, 2.3], 10, 1.4);
		}
	});
	const floor: V2[] = [
		[-8.4, 0],
		[8.4, 0],
		[8.4, -5],
		[-8.4, -5]
	];
	for (const [a, b] of [
		[
			[-8.4, 0],
			[-8.4, -5]
		],
		[
			[8.4, -5],
			[8.4, 0]
		]
	] as [V2, V2][])
		c.along(a, b, 0, (w) => pierced(c, [0, 0, w, 11], [], SHADE));
	cap(c, floor, 0.6, TRIM);
	cap(c, floor, 10, SHADE, true);
	for (let i = 0; i < 4; i++)
		box(c, [0, -1.5, 0.9 - i * 0.22], [18 - i * 0.6, 1.65 + i * 0.15, 1.8 - i * 0.45], TRIM, 'n');
}

function niches(c: Clay): void {
	const holes = rank(5, -7.4, 7.4, { y: 12.6, w: 1.7, h: 4.6 });
	pierced(c, [-8.4, 11, 8.4, 28], holes, STONE, {
		...{
			glass: c.detail ? STONE : dim(STONE, 0.6),
			deep: 0.7,
			n: 10,
			rings: [{ wide: 0.3, proud: 0.14, skin: TRIM }]
		}
	});
	for (const { x, y } of holes) {
		box(c, [x, y - 0.35, 0.2], [2.1, 0.35, 0.5], TRIM, 'n');
		const pose = { turn: x * 0.03, lean: x > 0 ? 1 : -1, arms: x ? 1 : 2 } as const;
		if (c.detail) statue(c, [x, y, -0.22], 3.2, FIGURE, pose);
		else box(c, [x, y, 0.3], [0.75, 3, 0.1], FIGURE, 'n e w up down');
	}
	moulding(c, line(-8.4, 8.4), 11, ledge(0.4, 0.7), TRIM, false);
	moulding(c, line(-8.4, 8.4), 17.9, ledge(0.3, 0.5), TRIM, false);
}

function rose(c: Clay, y: number, r: number): void {
	const n = c.detail ? 24 : 12;
	const ring = (q: number, m = n): V2[] =>
		Array.from({ length: m }, (_, i): V2 => {
			const a = (i / m) * Math.PI * 2;
			return [Math.cos(a) * q, y + Math.sin(a) * q];
		});
	const holes = Array.from({ length: 12 }, (_, i): V2[] => {
		const a = (i / 12) * Math.PI * 2;
		const k = c.detail ? 8 : 6;
		return Array.from({ length: k }, (_, j): V2 => {
			const t = (j / k) * Math.PI * 2;
			const [u, v] = [r * (0.64 + 0.25 * Math.cos(t)), r * 0.145 * Math.sin(t)];
			return [Math.cos(a) * u - Math.sin(a) * v, y + Math.sin(a) * u + Math.cos(a) * v];
		});
	});
	if (!c.detail) {
		// A stone wheel with its twelve petals and the round light in the middle.
		c.at(0, 0, 0.15, 0, () => sheet(c, ring(r + 0.6), [], TRIM));
		c.at(0, 0, 0.35, 0, () => {
			for (const petal of [...holes, ring(r * 0.24, 6)]) sheet(c, petal, [], GLASS);
		});
		return;
	}
	c.at(0, 0, 0.3, 0, () => sheet(c, ring(r + 0.6), [ring(r)], TRIM));
	c.at(0, 0, 0.06, 0, () => sheet(c, ring(r), [], GLASS));
	c.at(0, 0, 0.18, 0, () => sheet(c, ring(r), [...holes, ring(r * 0.24)], TRIM));
}

export function front(c: Clay): void {
	porch(c);
	niches(c);
	const [eaves, ridge] = [28, 37.4];
	c.flat(
		[
			[-8.4, eaves, 0],
			[8.4, eaves, 0],
			[0, ridge, 0]
		],
		STONE
	);
	rose(c, 23.6, 3.3);
	finial(c, [0, ridge + 0.4, 0], 0.4, 2.4);
	for (const x of [-7.95, 7.95]) lisene(c, x, [11, eaves], [0.9, 0.24], TRIM);
	// The frieze climbs the gable.
	const climb = (a: V3, b: V3, up: V3) =>
		plane(c, a, b, up, (w) => roundels(c, [0.9, w - 0.6], -1.55, 0.85, 0.26, 0.85, TRIM));
	climb([-8.4, eaves, 0], [0, ridge, 0], [-9.4, eaves + 8.4, 0]);
	climb([0, ridge, 0], [8.4, eaves, 0], [9.4, ridge + 8.4, 0]);
	for (const s of [1, -1]) {
		const x = s * 12.65;
		pierced(c, [x - 4.25, -1.5, x + 4.25, 11], [{ x, y: 4.6, w: 1.7, h: 5.4 }], FOOT, {
			...{ glass: GLASS, deep: 0.6, rings: [{ wide: 0.3, proud: 0.12, skin: TRIM }] }
		});
		pierced(c, [x - 4.25, 11, x + 4.25, 15.4], [], STONE);
		if (c.detail) moulding(c, line(x - 4.25, x + 4.25), 0, PLINTH, TRIM, false);
		moulding(c, line(x - 4.25, x + 4.25), 11, ledge(0.3, 0.5), TRIM, false);
		roundels(c, [x - 4.25, x + 4.25], 13.6, 0.9, 0.28, 0.85, TRIM);
		moulding(c, line(x - 4.25, x + 4.25), 14.5, cornice(0.6, 0.9), TRIM, false);
		// Where the front ends beside the tower, that stands half a metre back, and where the nave
		// stands before the slope over the aisle.
		const back = (at: number, y0: number, y1: number) => {
			const [a, b]: [V2, V2] = [
				[s * at, 0],
				[s * at, -0.8]
			];
			c.along(s > 0 ? a : b, s > 0 ? b : a, 0, (w) => pierced(c, [0, y0, w, y1], [], STONE));
		};
		back(16.9, -1.5, 15.4);
		back(8.4, 14, 20.6);
		const top: V2[] = [
			[x - 4.25, 0],
			[x + 4.25, 0],
			[x + 4.25, -0.8],
			[x - 4.25, -0.8]
		];
		cap(c, top, 15.39, TRIM);
		// The end of the aisle's roof, that leans on the nave.
		const slope: V3[] = [
			[s * 8.4, 14, -0.7],
			[s * 17, 14, -0.7],
			[s * 17, 14.4, -0.7],
			[s * 8.4, 20.3, -0.7]
		];
		c.flat(s > 0 ? slope : slope.reverse(), STONE);
		box(c, [s * 7.95, eaves - 0.35, -0.35], [1.35, 0.95, 1.35], TRIM);
		statue(c, [s * 7.95, eaves + 0.58, -0.35], 3.4, FIGURE, { turn: -s * 0.1, arms: 2 });
	}
}

/** One row of arches with both its faces, `deep` metres thick, its front at z. */
function row(c: Clay, [x0, x1]: V2, z: number, deep: number): void {
	const w = x1 - x0;
	const holes: Bow[] = rank(5, 0.4, w - 0.4, { y: -1.4, w: 2.9, h: 6.8 });
	const rings = [{ wide: 0.35, proud: 0.12, skin: TRIM }];
	const wall: [number, number, number, number] = [0, -1.5, w, 8];
	c.along([x0, z], [x1, z], 0, () => {
		pierced(c, wall, holes, STONE, { open: true, deep, n: 12, rings });
		moulding(c, line(0, w), 5.5, ledge(0.14, 0.3), TRIM, false);
		moulding(c, line(0, w), 7.2, cornice(0.4, 0.8), TRIM, false);
	});
	if (c.detail)
		c.along([x1, z - deep], [x0, z - deep], 0, () =>
			pierced(c, wall, holes, STONE, { open: true, deep: 0.01, n: 12 })
		);
}

/** Five arches on either side lead over to the houses the church was built with. */
export function arcades(c: Clay): void {
	for (const [x0, x1, z] of [
		[-45, -23.4, 0],
		[24.2, 45.2, -1]
	] as const) {
		row(c, [x0, x1], z, 0.8);
		if (c.detail) row(c, [x0, x1], z - 5.2, 0.8);
		const lid: V2[] = [
			[x0, z + 0.3],
			[x1, z + 0.3],
			[x1, z - 6.3],
			[x0, z - 6.3]
		];
		cap(c, lid, 8.05, SHEET);
		const [near, far] = [z, z - 6];
		const ceiling: V2[] = [
			[x0, near],
			[x1, near],
			[x1, far],
			[x0, far]
		];
		cap(c, ceiling, 6.6, SHADE, true);
		// The end away from the church, between ceiling and roof.
		const end: [V2, V2] = x0 < 0 ? [ceiling[3]!, ceiling[0]!] : [ceiling[1]!, ceiling[2]!];
		c.along(...end, 0, (w) => pierced(c, [0, 6.6, w, 8.05], [], STONE));
	}
}
