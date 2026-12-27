// The Neues Rathaus, 1867-1909, in two models: the front on Marienplatz with the tower, and the
// wings round the six courtyards, so that whoever stands in a side street does not pay for both.
import { ShapeUtils, Vector2 } from 'three';
import type { Clay, V2, V3 } from '../kit/clay';
import { shaped, type Opening, surround, wall } from '../kit/openings';
import { figure, pinnacle } from '../kit/ornament';
import { box, gable, lathe, ledge, moulding, polygon } from '../kit/shapes';
import { COPPER, LEAD, PANES, type Skin } from '../kit/skins';
import type { Model } from './model';
import { bay, FLOORS, LIME, RED, ROOF, SMOOTH, TRACERY } from './rathaus-bays';
import { rathausTower } from './rathaus-tower';
import { gatesOn, passages } from './rathaus-ways';

/** The front runs from Weinstrasse (x 0) to Dienerstrasse (x 97); all along it, the map's line. */
const WEST: V2 = [-27.4, -15.6];
const EAST: V2 = [64.7, 14.7];
/** Where the piers stand, from the turrets on the map, and where the older brick half begins. */
const PIERS = [
	0, 5.5, 10.8, 16.2, 21.5, 33.8, 38.8, 43.7, 48.9, 54, 59.4, 64.8, 70.1, 75.5, 80.9, 86.2, 91.6, 97
];
const [TOWER, BRICK_FROM] = [27.7, 59];

/** A gable with tracery and pinnacles that stands in front of the roof. */
function crest(c: Clay, x: number, w: number, h: number, field: Skin): void {
	const y = FLOORS.top;
	c.at(x, 0, 0.15, 0, () => {
		const steps: V2[] = [
			[-w / 2, y],
			[w / 2, y],
			[w / 2, y + h * 0.24],
			[w * 0.36, y + h * 0.3],
			[w * 0.33, y + h * 0.52],
			[w * 0.2, y + h * 0.58],
			[w * 0.17, y + h * 0.8],
			[0, y + h]
		];
		const left = steps
			.slice(2, -1)
			.reverse()
			.map(([a, b]): V2 => [-a, b]);
		const windows = [-0.2, 0, 0.2].map(
			(s): Opening => ({
				x: s * w,
				y: y + h * 0.1,
				w: w * 0.13,
				h: h * (s ? 0.33 : 0.42),
				head: 'point'
			})
		);
		shaped(c, [...steps, ...left], windows, field, { glass: LEAD, deep: 0.35 });
		const back = steps.concat(left).map(([a, b]): V3 => [a, b, -0.6]);
		c.flat(back.reverse(), field);
		for (const [a, b, tall] of [
			[0.5, 0.24, 3.6],
			[0.35, 0.52, 3],
			[0.185, 0.8, 2.6]
		] as const)
			for (const s of [1, -1]) pinnacle(c, [s * a * w, y + h * b - 0.5, -0.2], 0.55, tall, SMOOTH);
		figure(c, [0, y + h - 0.1, -0.25], 1.9, SMOOTH);
		if (c.detail)
			c.flat(
				[
					[-w * 0.17, y + h * 0.6, 0.06],
					[w * 0.17, y + h * 0.6, 0.06],
					[w * 0.1, y + h * 0.84, 0.06],
					[-w * 0.1, y + h * 0.84, 0.06]
				],
				TRACERY
			);
	});
}

/** The round turrets that end the front at both streets. */
function corner(c: Clay, x: number, z: number, r: number, from: number, to: number): void {
	c.at(x, 0, z, 0, () => {
		lathe(
			c,
			[
				[0.2, from - 2.6],
				[r * 0.6, from - 1.4],
				[r, from]
			],
			SMOOTH,
			{ sides: 8, faces: true, phase: Math.PI / 8 }
		);
		const ring = polygon(8, r, Math.PI / 8);
		ring.forEach((a, i) =>
			c.along(a, ring[(i + 1) % 8]!, 0, (w) => {
				const holes = [from + 1.4, from + 7.2, from + 13].map(
					(y): Opening => ({ x: w / 2, y, w: w * 0.56, h: 3.4, head: 'point' })
				);
				wall(
					c,
					[0, from, w, to - 6],
					holes.filter((o) => o.y + 4 < to - 6),
					SMOOTH,
					{ deep: 0.2 }
				);
			})
		);
		for (const y of [from, from + 5.8, from + 11.6, to - 6.4])
			moulding(c, ring, y - 0.3, ledge(0.25, 0.55), SMOOTH);
		lathe(
			c,
			[
				[r * 1.12, to - 6],
				[r * 0.6, to - 2.8],
				[0, to]
			],
			COPPER,
			{ sides: 8, faces: true, phase: Math.PI / 8 }
		);
	});
}

export const rathaus: Model = {
	name: 'Neues Rathaus',
	at: [19, -6],
	reach: 52,
	make(c, ground) {
		const y = ground(0, 0);
		c.flood = { ground: y, reach: 34, level: 0.85 };
		c.along(WEST, EAST, y, () => {
			for (let i = 0; i + 1 < PIERS.length; i++) {
				const x = PIERS[i]!;
				if (x === 21.5) continue;
				const field = x > BRICK_FROM ? RED : LIME;
				c.at(x, 0, 0, 0, () =>
					bay(c, { w: PIERS[i + 1]! - x, field, rich: 2, balcony: true, seed: i })
				);
			}
			c.at(TOWER, 0, -4.05, 0, () => rathausTower(c));
			crest(c, 10.8, 7.4, 11, LIME);
			crest(c, 46.3, 7.4, 11, LIME);
			crest(c, 78.2, 10.6, 13.5, RED);
			gable(c, [-0.2, -18.2, 97.2, -0.4], FLOORS.top + 0.3, FLOORS.ridge - FLOORS.top, ROOF, {
				over: 0,
				gables: LIME
			});
			corner(c, -1.2, -2.2, 1.55, 7, 31);
			corner(c, 96.6, 0.2, 1.75, 6.6, 31);
			corner(c, 80.4, 0.4, 1.35, 6.6, 29);
			box(c, [48.5, FLOORS.ridge + 0.1, -9.3], [97, 0.3, 0.3], COPPER);
		});
		passages(c, ground, y);
	}
};

/** The streets' outer line from Marienplatz round by Dienerstrasse, Landschaftstrasse, Weinstrasse. */
const STREETS: { from: V2; to: V2; brick?: boolean }[] = [
	{ from: [64.7, 14.7], to: [70.8, -2.4], brick: true },
	{ from: [70.8, -2.4], to: [79.9, -26.8], brick: true },
	{ from: [82.4, -25.9], to: [84, -30.5] },
	{ from: [84, -30.5], to: [94.6, -55] },
	{ from: [95.7, -54.7], to: [100.6, -65.5] },
	{ from: [100.6, -65.5], to: [61.5, -79.2] },
	{ from: [61.5, -79.2], to: [40.7, -86] },
	{ from: [40.7, -86], to: [-6, -101.2] },
	{ from: [-6, -101.2], to: [-14.6, -75.1] },
	{ from: [-14.6, -75.1], to: [-19.4, -56] },
	{ from: [-19.4, -56], to: [-28.7, -20] }
];

/** Where the street line steps sideways, a narrow piece of wall closes it. */
const JOGS: [V2, V2][] = [
	[
		[79.9, -26.8],
		[82.4, -25.9]
	],
	[
		[94.6, -55],
		[95.7, -54.7]
	]
];

/** The courtyards, walked so that their walls look inwards. */
const COURTS: V2[][] = [
	[
		[-6.4, -42.9],
		[-9.5, -31.6],
		[-7.9, -28],
		[9.2, -22.5],
		[12.4, -25.8],
		[18.6, -23],
		[16.8, -26.6],
		[23.8, -43.5],
		[26.6, -42.7],
		[31.6, -54.4],
		[24.8, -56.7],
		[24, -54.8],
		[7.9, -60],
		[-0.7, -63.8],
		[-4.3, -50.8],
		[0.6, -49.7],
		[2.3, -46.7],
		[1.6, -43.4],
		[-1.2, -41.8]
	],
	[
		[37.6, -39.6],
		[70.5, -28.5],
		[74.3, -39.6],
		[72.8, -43.4],
		[50.9, -51],
		[41.2, -51.3]
	],
	[
		[55.6, -60.3],
		[81.6, -51.7],
		[83.2, -54.9],
		[80.6, -61],
		[58, -67.9]
	],
	[
		[22.8, -67.5],
		[26.2, -66.6],
		[35.3, -64.6],
		[38.5, -74.7],
		[25.7, -78.5]
	],
	// Two narrow ones between the front on Marienplatz and the wing behind it.
	[
		[26.9, -23.2],
		[25, -17.8],
		[29.1, -16.4],
		[43.7, -11.3],
		[45.6, -17],
		[39.9, -18.9],
		[38.7, -15.3],
		[35, -16.6],
		[36.2, -20.1],
		[31.1, -21.9]
	],
	[
		[52.5, -15.4],
		[50.4, -9.2],
		[61.6, -5.4],
		[63.7, -11.5]
	]
];

/** Ridges of the wings: from, to, the width of the roof. Where two cross, their slopes meet. */
const RIDGES: [V2, V2, number][] = [
	[[65.6, -4], [80, -36], 12.6],
	[[78.4, -33.2], [90.6, -61.5], 12.8],
	[[95.8, -60.5], [-6, -94.6], 12.6],
	[[1.2, -98], [-20, -24], 17],
	[[20, -34.5], [75, -16], 21],
	[[31, -40], [49, -80], 11.5],
	[[46, -55], [86, -48], 9]
];

/** A flat roof under the gables: it closes what no slope covers between the wings and the courts. */
function lid(c: Clay): void {
	const rim: V2[] = [
		WEST,
		EAST,
		[79.9, -26.8],
		[100.6, -65.5],
		[40.7, -86],
		[-6, -101.2],
		[-28.7, -20]
	];
	const all = [rim, ...COURTS].flat();
	const at = (ring: V2[]) => ring.map(([x, z]) => new Vector2(x, z));
	for (const cut of ShapeUtils.triangulateShape(at(rim), COURTS.map(at))) {
		const spots = cut.map((i): V3 => [all[i]![0], FLOORS.top + 0.05, all[i]![1]]);
		const [p, q, o] = spots as [V3, V3, V3];
		const turn = (q[0] - p[0]) * (o[2] - p[2]) - (q[2] - p[2]) * (o[0] - p[0]);
		c.flat(turn > 0 ? [p, o, q] : spots, ROOF);
	}
}

/** The courts' walls begin this much under the square. */
const SUNK = 0.4;

function court(c: Clay, ring: V2[]): void {
	ring.forEach((a, i) =>
		c.along(ring[(i + 1) % ring.length]!, a, 0, (w) => {
			const n = Math.max(Math.round(w / 3.4), 1);
			const holes = [1.2, 6.9, 12.2, 17].flatMap((y, k) =>
				Array.from(
					{ length: n },
					(_, j): Opening => ({
						x: ((j + 0.5) * w) / n,
						y,
						w: Math.min(1.5, (w / n) * 0.5),
						h: [3.6, 3.4, 3, 2.2][k]!,
						head: k < 1 ? 'low' : 'flat'
					})
				)
			);
			// Where a passage opens the wall, no window of that floor stands in its arch.
			const gates = gatesOn(ring[(i + 1) % ring.length]!, a, SUNK);
			const free = holes.filter(({ x, y, w: wide }) =>
				gates.every((o) => y > o.h || Math.abs(x - o.x) > (o.w + wide) / 2 + 0.35)
			);
			const open = gates.map((o) => ({ ...o, fill: { through: true, deep: 0.04 } }));
			for (const o of gates) surround(c, o, 0.4, 0.14, SMOOTH, false);
			wall(c, [0, -2, w, FLOORS.top], w > 2.4 ? [...free, ...open] : [], LIME, {
				lights: 2,
				bars: [0.7],
				thin: true,
				glass: { ...LEAD, tint: PANES.tint },
				frame: SMOOTH,
				deep: 0.3
			});
			if (c.detail)
				moulding(
					c,
					[
						[0, 0],
						[w, 0]
					],
					FLOORS.top - 0.5,
					ledge(0.4, 0.7),
					SMOOTH,
					false
				);
		})
	);
}

export const rathausWings: Model = {
	name: 'Neues Rathaus, courts',
	at: [36, -52],
	reach: 58,
	// From Marienplatz the front hides all of this.
	near: 32,
	make(c, ground) {
		const y = ground(0, 0) - SUNK;
		c.flood = { ground: y, reach: 25, level: 0.28 };
		c.at(0, y, 0, 0, () => {
			STREETS.forEach(({ from, to, brick }, s) =>
				c.along(from, to, 0, (length) => {
					const n = Math.max(Math.round(length / 5.4), 1);
					for (let i = 0; i < n; i++)
						c.at((i * length) / n, 0, 0, 0, () =>
							bay(c, { w: length / n, field: brick ? RED : LIME, rich: 1, seed: i + s * 7 })
						);
				})
			);
			for (const [a, b] of JOGS) c.along(a, b, 0, (w) => wall(c, [0, -2, w, FLOORS.top], [], LIME));
			lid(c);
			for (const [a, b, w] of RIDGES)
				c.along(a, b, FLOORS.top, (l) =>
					gable(c, [0, -w / 2, l, w / 2], 0, w > 15 ? 9.6 : 8, ROOF, { over: 0.2, gables: LIME })
				);
			for (const x of [18, 52, 82]) {
				const at: V2 = [-6 + (106.6 * x) / 112, -101.2 + (35.7 * x) / 112];
				c.along(at, [at[0] - 0.948, at[1] - 0.318], 0, () => crest(c, 0, 8, 10.5, LIME));
			}
		});
	}
};

/** The walls of the six courts: in full only for whoever has come as far as the gate. */
export const rathausYards: Model = {
	name: 'Neues Rathaus, yards',
	at: [36, -42],
	reach: 45,
	near: 8,
	make(c, ground) {
		const y = ground(0, 0) - SUNK;
		c.flood = { ground: y, reach: 25, level: 0.28 };
		c.at(0, y, 0, 0, () => {
			for (const ring of COURTS) court(c, ring);
		});
	}
};
