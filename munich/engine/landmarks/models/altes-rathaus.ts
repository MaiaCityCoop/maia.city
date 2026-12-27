// The Altes Rathaus, 1470-1480: a hall with stepped gables that closes the east side of
// Marienplatz, and the old Talburg gate tower beside it. One walks through under both.
import type { Clay, V2 } from '../kit/clay';
import { onMap, paving, type Way } from '../kit/fort';
import { arches } from '../kit/gothic';
import { type Opening, shaped, sheet, surround, wall } from '../kit/openings';
import { clock, figure, finial, pinnacle } from '../kit/ornament';
import {
	box,
	cap,
	cornice,
	gable,
	lathe,
	ledge,
	moulding,
	polygon,
	prism,
	rectangle
} from '../kit/shapes';
import { COPPER, GOLD, LEAD, skin } from '../kit/skins';
import type { Model } from './model';

const WHITE = skin('plaster', 0xd9d0bb);
const STONE = skin('ashlar', 0xb3a78f);
const TILES = skin('tiles', 0x965f4a);

/** Metres along the gable from its north corner (x), and out over Marienplatz (z). */
const [WIDE, DEEP, EAVES, RIDGE] = [19.5, 31, 14.8, 25];
const PASSAGES: Opening[] = [5.2, 14.3].map((x) => ({ x, y: 0, w: 5.6, h: 6, head: 'low' }));
const TOWER = { x: 24.5, z: -15.7, size: 7.8 };

/** The stepped gable: seven steps up to the ridge, each with its own little battlement. */
function steps(): V2[] {
	const right: V2[] = [];
	const n = 6;
	for (let i = 0; i < n; i++) {
		const x = WIDE / 2 - (i * (WIDE / 2 - 1.3)) / n;
		const y = EAVES + ((i + 1) * (RIDGE + 1.4 - EAVES)) / n;
		right.push([x, y], [x - (WIDE / 2 - 1.3) / n, y]);
	}
	const mid = WIDE / 2;
	const left = right.map(([x, y]): V2 => [mid - x, y]).reverse();
	return [[0, 7.6], [WIDE, 7.6], ...right.map(([x, y]): V2 => [mid + x, y]), ...left];
}

function front(c: Clay): void {
	const through = PASSAGES.map((o) => ({ ...o, fill: { through: true, deep: DEEP / 2 } }));
	wall(c, [0, -1.5, WIDE, 7.6], through, STONE);
	const tall = [0.14, 0.38, 0.62, 0.86].map(
		(x): Opening => ({ x: x * WIDE, y: 8.9, w: 2.5, h: 5.2, head: 'point' })
	);
	const small = [0.3, 0.5, 0.7].map(
		(x): Opening => ({ x: x * WIDE, y: 16.2, w: 1.1, h: 2, head: 'low' })
	);
	const top: Opening[] = [{ x: WIDE / 2, y: 20.4, w: 1, h: 1.8, head: 'low' }];
	const ring = steps();
	shaped(c, ring, [...tall, ...small, ...top], WHITE, {
		lights: 2,
		bars: [0.55],
		tracery: true,
		frame: STONE,
		deep: 0.45
	});
	// Both halves of the gable are alike, so its back is the same outline turned round.
	c.at(WIDE, 0, -0.7, Math.PI, () => sheet(c, ring, [], WHITE));
	for (const o of tall) surround(c, o, 0.25, 0.12, STONE);
	for (const o of PASSAGES) surround(c, o, 0.45, 0.18, STONE, false);
	for (let i = 2; i < ring.length; i++) {
		const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!];
		const flat = Math.abs(a[1] - b[1]) < 0.01;
		c.flat(
			[
				[a[0], a[1], 0],
				[a[0], a[1], -0.7],
				[b[0], b[1], -0.7],
				[b[0], b[1], 0]
			],
			WHITE
		);
		if (!flat) continue;
		const x = (a[0] + b[0]) / 2;
		box(c, [x, a[1], -0.35], [Math.abs(a[0] - b[0]) + 0.2, 0.22, 1], TILES, 'none');
		pinnacle(c, [x, a[1] + 0.2, -0.35], 0.42, 1.9, STONE);
	}
	moulding(
		c,
		[
			[0, 0],
			[WIDE, 0]
		],
		7.3,
		ledge(0.3, 0.5),
		STONE,
		false
	);
	if (!c.detail) return;
	arches(c, [0.4, WIDE - 0.4], EAVES - 0.4, 0.9, 0.16, 0.8, STONE);
	for (const x of [0.26, 0.74]) {
		figure(c, [x * WIDE, 9.6, 0.45], 2.1, STONE);
		const console: V2[] = [
			[0.1, 8.6],
			[0.5, 9.6],
			[0, 9.6]
		];
		c.at(x * WIDE, 0, 0.3, 0, () => lathe(c, console, STONE, { sides: 8 }));
	}
}

function hall(c: Clay): void {
	c.at(0, 0, 0, 0, () => front(c));
	c.at(WIDE, 0, -DEEP, Math.PI, () => front(c));
	for (const [a, b] of [
		[
			[WIDE, 0],
			[WIDE, -DEEP]
		],
		[
			[0, -DEEP],
			[0, 0]
		]
	] as [V2, V2][])
		c.along(a, b, 0, (w) => {
			const row = [0.12, 0.31, 0.69, 0.88].map(
				(x): Opening => ({ x: x * w, y: 8.9, w: 2.4, h: 5, head: 'point' })
			);
			wall(c, [0, -1.5, w, 7.6], [], STONE);
			wall(c, [0, 7.6, w, EAVES], row, WHITE, {
				lights: 2,
				bars: [0.55],
				tracery: true,
				frame: STONE,
				deep: 0.45
			});
			moulding(
				c,
				[
					[0, 0],
					[w, 0]
				],
				EAVES - 0.5,
				cornice(0.4, 0.6),
				STONE,
				false
			);
		});
	c.at(0, 0, 0, Math.PI / 2, () =>
		gable(c, [-DEEP + 0.6, -WIDE, -0.6, 0], EAVES, RIDGE - EAVES, TILES, { over: 0.3 })
	);
}

/** The gate tower: a square shaft, four corner turrets, an eight-sided top and its long spire. */
function tower(c: Clay): void {
	const { size } = TOWER;
	const ring = rectangle(size, size);
	const arch: Opening = { x: size / 2, y: 0, w: 4.9, h: 6.6, head: 'point' };
	ring.forEach((a, i) =>
		c.along(a, ring[(i + 1) % 4]!, 0, (w) => {
			const open = i % 2 === 0;
			wall(
				c,
				[0, -1.5, w, 9],
				open ? [{ ...arch, fill: { through: true, deep: size / 2 } }] : [],
				STONE
			);
			if (open) surround(c, arch, 0.4, 0.16, STONE, false);
			const slits = [11.4, 17, 28.2].map(
				(y): Opening => ({ x: w / 2, y, w: 1.3, h: 2.5, head: 'low' })
			);
			wall(c, [0, 9, w, 32], slits, WHITE, { lights: 2, frame: STONE, deep: 0.4 });
			for (const o of slits) surround(c, o, 0.2, 0.08, STONE);
			clock(c, [w / 2, 24.2, 0.12], 1.7);
			if (c.detail) arches(c, [0.6, w - 0.6], 31, 0.9, 0.2, 0.7, STONE);
		})
	);
	for (const y of [8.8, 20.6]) moulding(c, ring, y, ledge(0.25, 0.4), STONE);
	moulding(c, ring, 31.6, cornice(0.5, 0.8), STONE);
	cap(c, ring, 32.4, TILES);
	for (const [x, z] of ring) turret(c, x, z);
	spire(c);
}

/** A six-sided turret that hangs on a corner of the tower. */
function turret(c: Clay, x: number, z: number): void {
	const at = polygon(6, 1.15, 0, x * 0.98, z * 0.98);
	c.at(x * 0.98, 0, z * 0.98, 0, () => {
		lathe(
			c,
			[
				[0.15, 25.4],
				[0.7, 26.6],
				[1.15, 28]
			],
			STONE,
			{ sides: 6, faces: true }
		);
		lathe(
			c,
			[
				[1.25, 34.3],
				[0.75, 37],
				[0, 40.4]
			],
			TILES,
			{ sides: 6, faces: true }
		);
		finial(c, [0, 40.3, 0], 0.16, 0.7);
	});
	prism(c, at, 28, 34.4, WHITE);
	if (c.detail)
		for (const [k, a] of at.entries())
			c.along(a, at[(k + 1) % 6]!, 0, (w) =>
				c.flat(
					[
						[w * 0.25, 30.4, 0.02],
						[w * 0.75, 30.4, 0.02],
						[w * 0.75, 32.4, 0.02],
						[w * 0.25, 32.4, 0.02]
					],
					LEAD
				)
			);
}

function spire(c: Clay): void {
	const eight = polygon(8, 3.5, Math.PI / 8);
	eight.forEach((a, i) =>
		c.along(a, eight[(i + 1) % 8]!, 0, (w) =>
			wall(c, [0, 32, w, 39.4], [{ x: w / 2, y: 34.6, w: 1, h: 2.8, head: 'low' }], WHITE, {
				deep: 0.3
			})
		)
	);
	moulding(c, eight, 39, cornice(0.45, 0.6), STONE);
	lathe(
		c,
		[
			[4.1, 39.3],
			[2.6, 44],
			[1.15, 50.4],
			[1.05, 50.6]
		],
		TILES,
		{ sides: 8, faces: true, phase: Math.PI / 8 }
	);
	lathe(
		c,
		[
			[0.75, 50.4],
			[0.75, 51.7],
			[1.1, 51.8],
			[0.5, 53],
			[0, 54.8]
		],
		COPPER,
		{ sides: 8 }
	);
	finial(c, [0, 54.4, 0], 0.28, 1.1, GOLD);
}

/** Where one can walk under the hall and the tower, in metres from Marienplatz. */
const world = (x: number, z: number): V2 =>
	onMap(
		[
			[106.9, 51.9],
			[93.6, 66.2]
		],
		x,
		z
	);
export const altesWays: readonly Way[] = [
	...PASSAGES.map((o) => ({ from: world(o.x, 0.5), to: world(o.x, -DEEP - 0.5), wide: o.w })),
	{ from: world(TOWER.x, -11.2), to: world(TOWER.x, -20.2), wide: 4.9 }
];

export const altesRathaus: Model = {
	name: 'Altes Rathaus',
	at: [110, 71],
	reach: 26,
	make(c, ground) {
		const y = ground(100, 60);
		c.flood = { ground: y, reach: 35, level: 0.7 };
		c.along([106.9, 51.9], [93.6, 66.2], y, () => {
			hall(c);
			c.at(TOWER.x, 0, TOWER.z, 0, () => tower(c));
		});
		for (const { from, to, wide } of altesWays) paving(c, ground, from, to, wide);
	}
};
