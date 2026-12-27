// The Propylaeen, 1854-1862: Klenze's gate of the Athenian kind, a Doric temple front between two
// towers. All its bodies are on the map, columns and pillars too, so the plan here is the map's.
// Metres from its middle: x along the square's side to the north, z out over the Koenigsplatz.
import { type Way, onMap, paving } from '../kit/fort';
import type { Clay, V2, V3 } from '../kit/clay';
import { pediment } from '../kit/classic';
import { surround, wall } from '../kit/openings';
import { box, cap, cornice, moulding, prism, rectangle } from '../kit/shapes';
import { dim, skin } from '../kit/skins';
import type { Famous } from './index';
import { coffers, doricBeam, girder, steps } from './kit-frieze';
import { carvedBand, crowd } from './kit-far';
import { battle } from './kit-relief';
import { lying, palmette, seated, statue } from './kit-statue';
import { crest, doric, ionic } from './kit-temple';

/** Large blocks, two long and one high, as the temples have them. */
const STONE = { ...skin('ashlar', 0xd0c7b2), span: 5.2 };
const TRIM = skin('plain', 0xcbc2ae);
const MARBLE = skin('plain', 0xd6cfbf);
const FIELD = skin('plain', 0xb2a897);
const ROOF = { ...skin('copper', 0x90a698), span: 5.2 };
const FLOOR = skin('ashlar', 0xa9a294);

/** The square's side of the gate on the map, from south to north. */
const EAST: [V2, V2] = [
	[-828.9, -947],
	[-819.4, -971]
];
const [MIDX, MIDZ] = [12.9, -13.18];
const MID = onMap(EAST, MIDX, MIDZ);

/** Half the hall's width and depth, half a tower's side, and where a tower's middle stands. */
const HALL = { x: 12.9, z: 13.18, floor: 1, order: 10, beam: 3.1 };
const TOWER = { half: 7.5, x: 20.38, gate: 8.5, loft: 18.5, sill: 23, top: 27 };
const ROAD = 1.9;
const CEILING = HALL.floor + HALL.order;
/** Where the hall's roof begins; its ridge is as high as the towers' floor. */
const EAVES = 15.25;

/** The road, the paths through both towers, and the place of the stage before the gate: what
 * passages.ts has to cut open so that one can walk here. */
export const propyWays: Way[] = [
	{ from: onMap(EAST, MIDX, 1.8), to: onMap(EAST, MIDX, -28), wide: 3.6 },
	...[-1, 1].map((s) => ({
		from: onMap(EAST, MIDX + s * TOWER.x, MIDZ + 9.2),
		to: onMap(EAST, MIDX + s * TOWER.x, MIDZ - 9.2),
		wide: 4.6
	})),
	{ from: onMap(EAST, 15.4, 17), to: onMap(EAST, 15.4, 2), wide: 23.4 }
];

/** One temple front: steps, six columns with a wide gap for the road, beam and gable. */
function front(c: Clay): void {
	const { x, z, floor, order, beam } = HALL;
	for (const s of [-1, 1] as const) {
		const [a, b] = s < 0 ? [-x, -ROAD] : [ROAD, x];
		c.at(0, 0, z - 1.2, 0, () => steps(c, [a, b], floor, 3, 0.4, STONE));
		// The floor's edge along the road.
		c.along([s * ROAD, s > 0 ? 0 : z], [s * ROAD, s > 0 ? z : 0], -1, (w) =>
			c.at(0, 0, 0, 0, () => wall(c, [0, 0, w, 1 + floor], [], STONE), [1, 1, 1])
		);
		for (const at of [2.98, 6.7, 10.1]) doric(c, [s * at, floor, 10.35], 0.82, order, TRIM);
	}
	const wide = 11.15;
	const y = CEILING;
	c.at(0, 0, 11.2, 0, () => {
		doricBeam(c, [-wide, wide], y, beam, TRIM, { bays: 11, out: 0.8 });
		pediment(c, [-wide, wide], y + beam, 3.4, TRIM, {
			out: 0.85,
			field: c.detail ? FIELD : dim(FIELD, 0.65),
			deep: 4,
			roof: ROOF
		});
		crest(c, [0, y + beam], wide, 3.4, [-4, 0.83], ROOF);
		group(c, y + beam + 0.1);
	});
	for (const s of [-1, 1] as const) {
		const [p, q]: [V2, V2] = [
			[s * wide, 11.2],
			[s * wide, TOWER.half - 0.4]
		];
		c.along(s > 0 ? p : q, s > 0 ? q : p, 0, (w) =>
			doricBeam(c, [0, w], y, beam, TRIM, { bays: 2, out: 0.8, ends: false })
		);
		palmette(c, [s * (wide + 0.5), y + beam + 0.25, 11.6], 1.3, MARBLE);
	}
	palmette(c, [0, y + beam + 4.1, 11.6], 1.7, MARBLE);
}

/** The young kingdom of Greece in the gable: someone enthroned, those who come, those who fell. */
function group(c: Clay, y: number): void {
	if (!c.detail) {
		crowd(c, [0, y, 0.12], [10.2, 3.2], MARBLE);
		return;
	}
	seated(c, [0, y, 0.42], 2.75, MARBLE);
	const row: [number, number, 0 | 1 | 2][] = [
		[1.5, 2.45, 1],
		[2.6, 2.25, 2],
		[3.7, 2, 0],
		[4.8, 1.75, 1]
	];
	for (const [x, h, arms] of row)
		for (const s of [1, -1] as const)
			statue(c, [s * x, y, 0.4], h, MARBLE, {
				lean: s > 0 ? 1 : -1,
				arms: s > 0 ? arms : (((arms + 1) % 3) as 0 | 1 | 2),
				turn: s * 0.5,
				stout: 1.25
			});
	for (const s of [1, -1] as const) {
		seated(c, [s * 6.1, y, 0.35], 1.5, MARBLE, s * 0.9);
		lying(c, [s * 7.9, y, 0.4], 1.5, s, MARBLE);
	}
}

/** Sixteen Ionic columns carry the hall; above it a wall joins the two towers. */
function hall(c: Clay): void {
	const { x, z, floor } = HALL;
	for (const s of [-1, 1] as const) {
		c.flat(
			[
				[s * ROAD, floor, s * (z - 1.2)],
				[s * x, floor, s * (z - 1.2)],
				[s * x, floor, -s * (z - 1.2)],
				[s * ROAD, floor, -s * (z - 1.2)]
			],
			FLOOR
		);
		for (const at of [2.87, 6.75])
			for (const v of [-5.76, -1.92, 1.92, 5.76])
				if (c.detail) ionic(c, [s * at, floor, v], 0.47, HALL.order, TRIM, 16);
				else box(c, [s * at, floor, v], [0.8, HALL.order, 0.8], TRIM, 'up down');
	}
	for (const [w, z0, z1] of [
		[11.1, -11.2, -7.5],
		[x, -7.5, 7.5],
		[11.1, 7.5, 11.2]
	] as const)
		coffers(c, [-w, z0, w, z1], CEILING + 0.95, 1.85, TRIM, dim(FIELD, 0.8));
	for (const s of [-1, 1]) {
		for (const at of [2.87, 6.75])
			girder(c, [s * at - 0.42, s * at + 0.42], CEILING, 1, [-9.6, 9.6], TRIM);
		girder(c, [-11.1, 11.1], CEILING, 1, s > 0 ? [9.6, 11.15] : [-11.15, -9.6], TRIM);
		for (const v of [7.9, -9.6])
			girder(c, [s * 10.35 - 0.75, s * 10.35 + 0.75], CEILING, 1, [v, v + 1.7], TRIM);
	}
	for (const turn of [0, Math.PI])
		c.at(0, 0, 0, turn, () => {
			girder(c, [-x, x], CEILING, 1, [5.5, 7.42], TRIM);
			c.at(0, 0, TOWER.half - 0.06, 0, () => {
				wall(c, [-x, CEILING, x, TOWER.sill - 0.9], [], STONE);
				moulding(
					c,
					[
						[-x, 0],
						[x, 0]
					],
					TOWER.sill - 1,
					cornice(0.5, 1),
					TRIM,
					false
				);
			});
			// Its back and its top, two metres thick, over the sunk roof of the hall.
			c.at(0, 0, -5.5, 0, () => wall(c, [-x, EAVES, x, TOWER.sill], [], STONE));
			box(c, [0, TOWER.sill - 0.05, 6.5], [2 * x, 0.1, 2], TRIM, 'e w down');
		});
	// Between the walls the hall has the gable roof that both temple fronts promise.
	for (const s of [1, -1]) {
		const slope: V3[] = [
			[0, TOWER.loft, 5.6],
			[s * x, EAVES, 5.6],
			[s * x, EAVES, -5.6],
			[0, TOWER.loft, -5.6]
		];
		c.flat(s > 0 ? slope : slope.reverse(), ROOF);
	}
}

/** A gateway through a tower's foot, with a frame and a straight cornice over it. */
function foot(c: Clay, w: number, outer: boolean): void {
	const { gate, loft } = TOWER;
	const door = { x: w / 2, y: 0, w: 5, h: gate, head: 'flat' } as const;
	wall(c, [0, -1, w, loft], [{ ...door, fill: { through: true, deep: 5 } }], STONE);
	if (c.detail) surround(c, door, 0.62, 0.16, TRIM, false);
	if (c.detail) box(c, [w / 2, gate + 0.95, 0.24], [7.1, 0.34, 0.48], TRIM, 'n');
	const socle: V2[] = c.detail
		? [
				[0.22, -1],
				[0.22, 0.75],
				[0.06, 0.95],
				[0, 0.95]
			]
		: [
				[0.2, 0],
				[0.2, 0.9]
			];
	for (const [a, b] of [
		[0, w / 2 - 3.12],
		[w / 2 + 3.12, w]
	] as const)
		moulding(
			c,
			[
				[a, 0],
				[b, 0]
			],
			0,
			socle,
			STONE,
			false
		);
	if (!outer) return;
	// What the towers are known for: a band of fighting Greeks, and nothing else on the bare wall.
	const [a, b, y, h] = [1.5, w - 1.5, 12, 2.5];
	box(c, [w / 2, y - 0.28, 0.1], [b - a + 0.5, 0.28, 0.2], TRIM, c.detail ? 'n' : 'n e w');
	box(c, [w / 2, y + h, 0.13], [b - a + 0.5, 0.26, 0.26], TRIM, c.detail ? 'n' : 'n e w');
	box(c, [w / 2, y, 0.02], [b - a, h, 0.04], dim(FIELD, c.detail ? 1 : 0.6), 'n up down');
	if (c.detail) battle(c, [a, b], y, h, 0.04, MARBLE);
	else carvedBand(c, [a, b], [y, h], 0.16, MARBLE);
}

/** The open storey on top: square pillars, five openings to each side, and a heavy beam. */
function loggia(c: Clay): void {
	const { half, loft, sill, top } = TOWER;
	const ring = rectangle(2 * half, 2 * half);
	const high = sill - loft;
	moulding(c, ring, loft - 0.75, cornice(0.45, 0.85), TRIM);
	cap(c, ring, loft + 0.02, FLOOR);
	const edge = half - 1.05;
	for (const [x, z] of rectangle(2 * edge, 2 * edge)) {
		box(c, [x, loft, z], [2.1, high, 2.1], STONE, 'down up');
		if (c.detail) box(c, [x, sill - 0.4, z], [2.26, 0.4, 2.26], TRIM, 'up');
	}
	for (const at of [-3.2, -1.07, 1.07, 3.2])
		for (const [x, z] of [
			[at, half - 0.5],
			[at, 0.5 - half],
			[half - 0.5, at],
			[0.5 - half, at]
		] as V2[]) {
			box(c, [x, loft, z], [0.88, high, 0.88], STONE, 'down up');
			if (!c.detail) continue;
			box(c, [x, loft, z], [1, 0.3, 1], TRIM);
			box(c, [x, sill - 0.36, z], [1.02, 0.36, 1.02], TRIM, 'up');
		}
	cap(c, ring, sill, dim(TRIM, 0.75), true);
	moulding(
		c,
		ring,
		sill,
		[
			[0, 0],
			[0, 0.8],
			[0.1, 0.85],
			[0.1, 1],
			[0, 1],
			[0, 1.9]
		],
		STONE
	);
	moulding(c, ring, sill + 1.9, cornice(0.75, 0.9), TRIM);
	// A low step of stone, and on it a roof so flat that only the air sees it.
	cap(c, ring, sill + 2.8, TRIM);
	const lid = rectangle(2 * half - 1.2, 2 * half - 1.2);
	prism(c, lid, sill + 2.7, top - 0.85, STONE);
	lid.forEach(([x0, z0], i) => {
		const [x1, z1] = lid[(i + 1) % 4]!;
		c.flat(
			[
				[x0, top - 0.85, z0],
				[x1, top - 0.85, z1],
				[0, top, 0]
			],
			ROOF
		);
	});
}

function tower(c: Clay, side: 1 | -1): void {
	const { half, gate } = TOWER;
	const ring = rectangle(2 * half, 2 * half);
	c.at(side * TOWER.x, 0, 0, 0, () => {
		ring.forEach((a, i) => c.along(a, ring[(i + 1) % 4]!, 0, (w) => foot(c, w, i !== 2 - side)));
		cap(c, rectangle(5, 5), gate, dim(TRIM, 0.7), true);
		loggia(c);
	});
}

const make: Famous['model']['make'] = (c, ground) => {
	const y = ground(...MID);
	c.flood = { ground: y, reach: 30, level: 0.75 };
	const turn = Math.atan2(EAST[1][1] - EAST[0][1], EAST[1][0] - EAST[0][0]);
	c.at(MID[0], y, MID[1], turn, () => {
		for (const half of [0, Math.PI]) c.at(0, 0, 0, half, () => front(c));
		hall(c);
		for (const s of [1, -1] as const) tower(c, s);
	});
	for (const { from, to, wide } of propyWays.slice(0, 3)) paving(c, ground, from, to, wide + 0.4);
	// The map draws a stage on the lawn before the gate as a house. The lawn is all that is there;
	// three flat stones in the grass, a foot wide, keep to the outline the map has of it.
	for (const [x, z] of [
		[5.4, 4.8],
		[5.4, 15.4],
		[24, 14.2]
	] as const)
		paving(c, ground, onMap(EAST, x, z), onMap(EAST, x, z - 0.3), 0.3);
};

export const propylaeen: Famous = {
	model: { name: 'Propyläen', at: MID, reach: 32, near: 90, make },
	patch: {
		name: 'Propyläen',
		ring: [
			onMap(EAST, -16, -28),
			onMap(EAST, 42, -28),
			onMap(EAST, 42, 1),
			onMap(EAST, 18, 14),
			onMap(EAST, 8, 14),
			onMap(EAST, -16, 1)
		]
	}
};
