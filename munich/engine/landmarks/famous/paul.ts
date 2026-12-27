// St. Paul beside the Theresienwiese, 1892-1906 by Georg von Hauberrisser: a grey Gothic basilica
// with two spires to the west, 76 m, and the great tower over its crossing, 97 m, which was
// modelled on the cathedral of Frankfurt. Everything here is in metres from the middle of the
// nave, x to the east and z to the south, as it lies on the map.
import type { Clay, V2, V3 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { limb } from '../kit/ornament';
import { ledge } from '../kit/shapes';
import { DARK } from '../kit/skins';
import type { Famous } from '.';
import { buttress, flower, tent, trim, wimperg } from './kit-churches';
import { frame, spike } from './kit-gothic';
import { churchWall, eyeFar } from './kit-yonder';
import { ASHLAR, bays, door, line, RIM, SHEET, STONE, TILES, TRACERY } from './paul-parts';
import { greatTower, westTower } from './paul-towers';
import { chapels, SIDE } from './paul-chapels';
import { westFront } from './paul-front';

const NAVE = { west: -32.5, east: 17, half: 7.4, eaves: 24.5, ridge: 34 };
const AISLE = { half: 13.9, eaves: 11.5, lean: 15.6 };
const ARM = { west: 4.5, east: 16.7, north: -19, south: 18.9, eaves: 24.5, ridge: 33 };
const CHOIR: V2[] = [
	[30.5, 6.4],
	[40.8, 6.4],
	[44.8, 2.6],
	[44.8, -2.6],
	[40.8, -6.1],
	[30.5, -6.1]
];

function nave(c: Clay): void {
	const { west, half, eaves, ridge } = NAVE;
	for (const s of [1, -1]) {
		const run = (x0: number, x1: number, z: number): [V2, V2] =>
			s > 0
				? [
						[x0, z],
						[x1, z]
					]
				: [
						[x1, -z],
						[x0, -z]
					];
		const [a, b] = run(-25, ARM.west, half);
		bays(c, a, b, 4, [AISLE.lean - 0.4, eaves], { y: 16.8, w: 3, h: 6.4, lights: 2 }, null);
		c.along(a, b, 0, (l) => {
			for (let i = 1; i < 4; i++)
				buttress(c, (i * l) / 4, 0.8, [[eaves - 1.2, 0.45]], ASHLAR, STONE, AISLE.lean - 0.5);
		});
		line(c, a, b, eaves - 0.7, 0.5, 0.8);
		// The map shows a deeper chapel in the south where the north aisle has its fourth bay.
		const [p, q] = run(-23, s > 0 ? SIDE : ARM.west, AISLE.half);
		const n = s > 0 ? 3 : 4;
		bays(c, p, q, n, [-1.5, AISLE.eaves], { y: 3.6, w: 3, h: 6.2, lights: 3 }, [
			[4.2, 1.7],
			[9.4, 1.2]
		]);
		line(c, p, q, AISLE.eaves - 0.6, 0.4, 0.7);
		trim(c, [p, q], -0.4, plinth, STONE, false);
		const roof: V3[] = [
			[-25.5, AISLE.eaves - 0.1, s * (AISLE.half + 0.4)],
			[ARM.west, AISLE.eaves - 0.1, s * (AISLE.half + 0.4)],
			[ARM.west, AISLE.lean, s * (half - 0.1)],
			[-25.5, AISLE.lean, s * (half - 0.1)]
		];
		c.flat(s > 0 ? roof : roof.reverse(), SHEET);
		const top: V3[] = [
			[west, eaves - 0.2, s * (half + 0.5)],
			[NAVE.east, eaves - 0.2, s * (half + 0.5)],
			[NAVE.east, ridge, 0],
			[west, ridge, 0]
		];
		c.flat(s > 0 ? top : top.reverse(), TILES);
	}
	limb(c, [west, ridge, 0], [NAVE.east, ridge, 0], 0.16, STONE);
}
const plinth: V2[] = [
	[0.28, -1.2],
	[0.28, 1.5],
	[0, 1.8]
];

/** The gabled front of a transept: one great window over a door, between two buttresses. */
function gable(c: Clay, w: number): void {
	const { eaves, ridge } = ARM;
	const mid = w / 2;
	const holes: Opening[] = [{ x: mid, y: 8.6, w: 5.6, h: 13.4, head: 'point' }];
	churchWall(
		c,
		[0, -1.5, w, eaves],
		holes,
		ASHLAR,
		{
			lights: 4,
			bars: [0.34, 0.68],
			tracery: true,
			frame: TRACERY,
			deep: 0.9,
			bar: 0.15
		},
		RIM
	);
	frame(c, holes[0]!, 0.4, 0.16, STONE);
	trim(
		c,
		[
			[0, 0],
			[w, 0]
		],
		7.4,
		ledge(0.3, 0.5),
		STONE,
		false
	);
	wimperg(c, [0, w], eaves - 0.4, ridge - eaves + 1, STONE, {
		thick: 0.5,
		buds: 7,
		field: ASHLAR,
		eye: 1
	});
	if (!c.detail) c.at(0, 0, 0.5, 0, () => eyeFar(c, mid, eaves + 2.9, 1, DARK));
	for (const x of [0.7, w - 0.7]) {
		buttress(
			c,
			x,
			1.4,
			[
				[7.6, 1.5],
				[17, 1.1]
			],
			ASHLAR,
			STONE
		);
		spike(c, [x, eaves - 1, 0], 1.3, 7.4, STONE);
	}
	door(c, mid, 2.6, 5);
}

/** One arm of the transept: its front, its two sides and its roof. */
function arm(c: Clay, s: 1 | -1): void {
	const { west, east, eaves, ridge } = ARM;
	const end = s > 0 ? ARM.south : ARM.north;
	const [a, b]: [V2, V2] =
		s > 0
			? [
					[west, end],
					[east, end]
				]
			: [
					[east, end],
					[west, end]
				];
	c.along(a, b, 0, (w) => gable(c, w));
	const half = NAVE.half;
	const sides: [V2, V2][] =
		s > 0
			? [
					[
						[west, half],
						[west, end]
					],
					[
						[east, end],
						[east, half]
					]
				]
			: [
					[
						[west, end],
						[west, -half]
					],
					[
						[east, -half],
						[east, end]
					]
				];
	for (const [p, q] of sides) {
		bays(c, p, q, 1, [-1.5, eaves], { y: 14.6, w: 2.8, h: 7.8, lights: 2 }, null);
		line(c, p, q, eaves - 0.7, 0.5, 0.8);
	}
	const mid = (west + east) / 2;
	const [w, e] = [west - 0.5, east + 0.5];
	const west2: V3[] = [
		[w, eaves - 0.2, 0],
		[w, eaves - 0.2, end],
		[mid, ridge, end],
		[mid, ridge, 0]
	];
	const east2: V3[] = [
		[e, eaves - 0.2, end],
		[e, eaves - 0.2, 0],
		[mid, ridge, 0],
		[mid, ridge, end]
	];
	for (const face of [west2, east2]) c.flat(s > 0 ? face : face.reverse(), TILES);
	limb(c, [mid, ridge, 0], [mid, ridge, end], 0.16, STONE);
}

function choir(c: Clay): void {
	const eaves = NAVE.eaves;
	const steps = [
		[7, 1.5],
		[16, 1.1],
		[22, 0.7]
	] as const;
	const n = [1, 1, 1, 1, 1];
	CHOIR.slice(0, -1).forEach((a, i) => {
		const b = CHOIR[i + 1]!;
		const wide = i === 0 || i === 4;
		const count = wide ? 2 : n[i]!;
		bays(c, a, b, count, [-1.5, eaves], { y: 7.4, w: 2.4, h: 14.4, lights: 2 }, steps);
		line(c, a, b, eaves - 0.7, 0.5, 0.8);
	});
	for (const [x, z] of CHOIR.slice(1, 5)) spike(c, [x + 0.35, 22.4, z * 1.06], 0.8, 5, STONE);
	const rim = CHOIR.map(([x, z]): V2 => [x > 31 ? x + 0.4 : x, z * 1.07]);
	const top: V3 = [39, NAVE.ridge, 0];
	tent(c, rim, eaves - 0.2, [[30, NAVE.ridge, 0], top], TILES);
	flower(c, top, 1.6, STONE);
}

export const paul: Famous = {
	model: {
		name: 'St. Paul',
		at: [-1731, 110.5],
		reach: 46,
		near: 100,
		make(c, ground) {
			const y = ground(-1772, 110.5);
			c.flood = { ground: y, reach: 60, level: 0.5 };
			c.at(-1735, y, 110.5, 0, () => {
				nave(c);
				arm(c, 1);
				arm(c, -1);
				choir(c);
				chapels(c);
				westFront(c);
				westTower(c, -29, -11.4);
				westTower(c, -29, 11);
				greatTower(c, 24.4, 0.2);
			});
		}
	},
	patch: {
		name: 'St. Paul',
		ring: [
			[-1773, 90],
			[-1689, 90],
			[-1689, 131],
			[-1773, 131]
		]
	},
	tips: [
		{ metres: 97, x: -1710.6, z: 110.7, within: 6 },
		{ metres: 76, x: -1764, z: 99.1, within: 5 },
		{ metres: 76, x: -1764, z: 121.5, within: 5 }
	]
};
