// The Isartor of 1337: the one town gate that still has its tower, 38 m to the ridge, its outer
// court and its two flank towers.
import type { Clay, V2 } from '../kit/clay';
import { flank, merlons, onMap, paving, type Way } from '../kit/fort';
import { arches } from '../kit/gothic';
import { type Opening, surround, wall } from '../kit/openings';
import { clock, finial } from '../kit/ornament';
import { box, cornice, gable, lathe, ledge, moulding, polygon, rectangle } from '../kit/shapes';
import { skin } from '../kit/skins';
import type { Model } from './model';

const PLASTER = skin('plaster', 0xcdbf9f);
const STONE = skin('ashlar', 0xaea38d);
const TILES = skin('tiles', 0x965f4a);
const FRESCO = skin('fresco', 0xb98d5a);

function isartorTower(c: Clay): void {
	const [w0, d, top] = [13.3, 8, 25];
	const ring = rectangle(w0, d, w0 / 2, -d / 2);
	const gate: Opening = { x: w0 / 2, y: 0, w: 4.8, h: 7, head: 'point' };
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const long = i % 2 === 0;
			wall(
				c,
				[0, -1.5, w, 10],
				long ? [{ ...gate, fill: { through: true, deep: d / 2 } }] : [],
				PLASTER
			);
			const rows = [12.2, 16].flatMap((y) =>
				(long ? [0.24, 0.76] : [0.5]).map(
					(x): Opening => ({ x: x * w, y, w: 1, h: 1.9, head: 'low' })
				)
			);
			wall(c, [0, 10, w, top], rows, PLASTER, { deep: 0.5 });
			if (long) {
				surround(c, gate, 0.5, 0.2, STONE, false);
				// The clock towards the Tal runs backwards, in memory of Karl Valentin.
				clock(c, [w / 2, 20.7, 0.14], 1.75, { backwards: i === 2 });
			}
			if (c.detail) arches(c, [0.4, w - 0.4], top - 1.5, 1, 0.3, 0.9, STONE);
		})
	);
	moulding(c, ring, 9.8, ledge(0.25, 0.4), STONE);
	moulding(c, ring, top - 0.4, cornice(0.5, 0.8), STONE);
	gable(c, [0, -d, w0, 0], top + 0.95, 11.4, TILES, { hips: [2.8, 2.8], over: 0.4 });
	for (const [x, z] of ring) {
		c.at(x, 0, z, 0, () => {
			lathe(
				c,
				[
					[1.05, -1.5],
					[1.05, 20],
					[1.25, 20.6]
				],
				PLASTER,
				{ sides: 8, faces: true }
			);
			lathe(
				c,
				[
					[1.25, 20.6],
					[1.25, 26.6]
				],
				PLASTER,
				{ sides: 8, faces: true }
			);
			lathe(
				c,
				[
					[1.5, 26.6],
					[0.8, 29],
					[0, 32]
				],
				TILES,
				{ sides: 8, faces: true }
			);
			finial(c, [0, 31.9, 0], 0.15, 0.6);
		});
	}
	for (const x of [2.8, w0 - 2.8]) finial(c, [x, 37.1, -d / 2], 0.2, 0.9);
}

/** The outer court: two walls and the front with three arches under the fresco of 1835. */
function barbican(c: Clay): void {
	const [x0, x1, z0, z1] = [-6, 19.5, -1, 18.2];
	const gates: Opening[] = [
		[0.24, 3.3, 5],
		[0.5, 4.7, 6.4],
		[0.76, 3.3, 5]
	].map(([t, w, h]) => ({ x: (x1 - x0 + 2) * t!, y: 0, w: w!, h: h!, head: 'point' }));
	for (const [a, b, s] of [
		[[x0 - 1, z1], [x1 + 1, z1], 1],
		[[x1 + 1, z1 - 2.2], [x0 - 1, z1 - 2.2], -1]
	] as [V2, V2, number][])
		c.along(a, b, 0, (w) => {
			const holes = gates.map((o) => ({
				...o,
				x: s > 0 ? o.x : w - o.x,
				fill: { through: true, deep: 1.1 }
			}));
			wall(c, [0, -1.5, w, 11], holes, PLASTER);
			for (const o of holes) surround(c, o, 0.35, 0.14, STONE, false);
			if (s < 0) return;
			fresco(c, w);
		});
	merlons(
		c,
		[
			[x0 - 1, z1],
			[x1 + 1, z1]
		],
		11,
		PLASTER,
		true
	);
	merlons(
		c,
		[
			[x1 + 1, z1 - 2.2],
			[x0 - 1, z1 - 2.2]
		],
		11,
		PLASTER,
		true
	);
	box(c, [(x0 + x1) / 2, 10.9, z1 - 1.1], [x1 - x0 + 2, 0.12, 2.2], STONE);
	court(c, [x0, x1, z0, z1]);
}

/** The entry of Emperor Ludwig after his victory of 1322, painted over the arches. */
function fresco(c: Clay, w: number): void {
	c.flat(
		[
			[3, 7.4, 0.05],
			[w - 3, 7.4, 0.05],
			[w - 3, 9.9, 0.05],
			[3, 9.9, 0.05]
		],
		FRESCO,
		{
			uv: [
				[0, 0.02],
				[w / 6, 0.02],
				[w / 6, 0.98],
				[0, 0.98]
			]
		}
	);
	for (const y of [7.1, 9.9])
		moulding(
			c,
			[
				[2.8, 0],
				[w - 2.8, 0]
			],
			y,
			ledge(0.2, 0.3),
			STONE,
			false
		);
}

/** The side walls between the tower and the outer front. */
function court(c: Clay, [x0, x1, z0, z1]: readonly [number, number, number, number]): void {
	for (const s of [1, -1]) {
		const [out, inn] = s > 0 ? [x1, x1 - 1.2] : [x0, x0 + 1.2];
		const lines: [V2, V2][] =
			s > 0
				? [
						[
							[out, z1],
							[out, z0]
						],
						[
							[inn, z0],
							[inn, z1]
						]
					]
				: [
						[
							[out, z0],
							[out, z1]
						],
						[
							[inn, z1],
							[inn, z0]
						]
					];
		for (const [a, b] of lines) {
			c.along(a, b, 0, (w) => wall(c, [0, -1.5, w, 7], [], PLASTER));
			merlons(c, [a, b], 7, PLASTER, true);
		}
		box(c, [s > 0 ? 16.4 : -3, -1.5, -0.6], [6.4, 8.5, 1.2], PLASTER);
	}
}

const ISAR: [V2, V2] = [
	[454.6, 247.1],
	[465.3, 239.2]
];
export const isartor: Model = {
	name: 'Isartor',
	at: [470, 254],
	reach: 28,
	make(c, ground) {
		const y = ground(462, 245);
		c.flood = { ground: y, reach: 28, level: 0.8 };
		c.along(...ISAR, y, () => {
			isartorTower(c);
			barbican(c);
			flank(c, polygon(8, 6.7, Math.PI / 8, 22.6, 23.4), 16, PLASTER);
			flank(c, polygon(8, 6.7, Math.PI / 8, -9.4, 22.7), 16, PLASTER);
		});
		for (const w of isarWays) paving(c, ground, w.from, w.to, w.wide);
	}
};
export const isarWays: Way[] = [
	{ from: onMap(ISAR, 6.65, 3.4), to: onMap(ISAR, 6.65, -8.5), wide: 4.8 },
	...[
		[-7 + 27.5 * 0.24, 3.3],
		[6.75, 4.7],
		[-7 + 27.5 * 0.76, 3.3]
	].map(([x, wide]) => ({ from: onMap(ISAR, x!, 20.4), to: onMap(ISAR, x!, 15.4), wide: wide! }))
];
