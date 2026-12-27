// The Staatliche Antikensammlungen, 1838-1848: Ziebland's answer to the Glyptothek across the
// square, a Corinthian temple front high up on steps that come down on three sides.
// Metres along the front from east (x 0) to west (x 67.2), and z out over the square.
import type { Clay, V2 } from '../kit/clay';
import { pediment, pilaster } from '../kit/classic';
import { onMap } from '../kit/fort';
import { type Opening, surround, wall } from '../kit/openings';
import { box, cap, gable } from '../kit/shapes';
import { dim, OAK, PANES, type Skin, skin } from '../kit/skins';
import type { Famous } from './index';
import { beam, coffers, footing, girder, shrine } from './kit-frieze';
import { crowd } from './kit-far';
import { clearPanes, joints } from './kit-joints';
import { lying, palmette, seated, statue } from './kit-statue';
import { capital, corinthian, crest } from './kit-temple';

/** Large blocks, two long and one high, as the temples have them. */
const STONE = { ...skin('ashlar', 0xd6ccb5), span: 5.2 };
const TRIM = skin('plain', 0xd2c8b2);
const WALL = skin('plain', 0xcfc4ad);
const MARBLE = skin('plain', 0xdcd6c8);
const FIELD = skin('plain', 0xb1a796);
const HOLLOW = skin('plaster', 0xb5ac9b);
const FRAME = skin('plain', 0x8c867a);
const PLASTER = skin('plaster', 0xc9bda4);
const ROOF = { ...skin('copper', 0x8a9a8e), span: 5.2 };
const MILK = skin('plain', 0xdcddd8);

const FRONT: [V2, V2] = [
	[-752.1, -861.9],
	[-814.3, -887.4]
];
const [WIDE, DEEP] = [67.2, 26.6];
/** The outline of the porch on the map, and in it the island the columns stand on. */
const JUT = [20.45, 44.1] as const;
const PORCH = { from: 21, to: 43.55, out: 4.35, floor: 3, order: 9.7, beam: 2.3, rise: 3.5 };
const MID = (PORCH.from + PORCH.to) / 2;
const EAVES = 13;
/** Two courts, x0, z0, x1, z1, and the ways the map leads into the first. The second gets the same
 * gate in the other side, for the house is built alike on both. */
const COURTS = [
	[10.3, -22.35, 20.55, -11.9],
	[44.25, -22.3, 55.1, -11.35]
] as const;
const WAYS = {
	east: { z: -13.6, wide: 2.8, high: 3.23 },
	west: { z: -13.6, wide: 2.8, high: 3.23 },
	back: { x: 16.13, wide: 2.79, high: 3 }
};

const CASEMENT = { glass: PANES, lights: 2, bars: [0.66], frame: FRAME, deep: 0.3, thin: true };
type Hole = Opening & { fill?: object };
const passage = (x: number, wide: number, high: number, deep: number): Hole => ({
	x,
	y: 0,
	w: wide,
	h: high,
	head: 'flat',
	fill: { through: true, deep }
});

/** The steps go round the porch, so the floor under the columns is an island in them. */
function stairs(c: Clay): void {
	const { from, to, out, floor } = PORCH;
	const n = c.detail ? 17 : 5;
	const [rise, tread] = [floor / n, 3.35 / n];
	for (let i = 0; i < n; i++) {
		const by = 0.02 + tread * (i + (c.detail ? 0 : 1));
		const y = floor - rise * (i + 1);
		const low = i === n - 1 ? 1.5 : 0;
		box(
			c,
			[MID, y - low, (out + by) / 2],
			[to - from + 2 * by, rise + low, out + by],
			STONE,
			'n down'
		);
	}
}

function porch(c: Clay): void {
	const { from, to, out, floor, order, beam: high, rise } = PORCH;
	const y = floor + order;
	stairs(c);
	const step = (to - from - 1.7) / 7;
	for (let i = 0; i < 8; i++)
		corinthian(c, [from + 0.85 + i * step, floor, out - 0.85], 0.56, order, TRIM);
	c.at(0, 0, out - 0.25, 0, () => {
		beam(c, [from + 0.2, to - 0.2], y, high, TRIM, { out: 0.75 });
		pediment(c, [from + 0.1, to - 0.1], y + high, rise, TRIM, {
			out: 0.8,
			field: c.detail ? FIELD : dim(FIELD, 0.65),
			deep: 20,
			roof: ROOF
		});
		crest(c, [MID, y + high], (to - from) / 2 - 0.1, rise, [-20, 0.78], ROOF);
		bavaria(c, y + high + 0.1);
	});
	for (const s of [0, 1]) {
		const x = s ? to - 0.2 : from + 0.2;
		const [p, q]: V2[] = [
			[x, s ? out - 0.25 : -15],
			[x, s ? -15 : out - 0.25]
		];
		c.along(p!, q!, 0, (w) => {
			beam(c, [0, w], y, high, TRIM, { out: 0.75 });
			wall(c, [s ? out : 0, EAVES - 2.2, s ? w : w - out, y], [], STONE);
		});
	}
	c.along([to - 0.2, -15], [from + 0.2, -15], 0, (w) => {
		wall(c, [0, EAVES - 0.4, w, y + high], [], STONE);
		pediment(c, [0, w], y + high, rise, TRIM, { out: 0.4, field: STONE });
	});
	for (const s of [-1, 1]) palmette(c, [MID + s * 12, y + high + 0.2, out + 0.2], 1.3, MARBLE);
	palmette(c, [MID, y + high + rise + 0.7, out + 0.2], 1.9, MARBLE);
	vestibule(c);
}

/** Behind the columns: a coffered ceiling, one tall door, and pilasters that answer the columns. */
function vestibule(c: Clay): void {
	const { from, to, out, floor, order } = PORCH;
	const y = floor + order + 0.85;
	const low = y - 0.85;
	girder(c, [from + 0.25, to - 0.25], low, 0.9, [out - 1.3, out - 0.29], TRIM);
	for (const x of [from + 0.75, to - 0.75])
		girder(c, [x - 0.48, x + 0.48], low, 0.9, [0, out - 1.3], TRIM);
	coffers(c, [from + 0.2, -0.2, to - 0.2, out - 0.3], y, 1.5, TRIM, dim(FIELD, 0.9));
	const door: Opening = { x: MID, y: floor, w: 3, h: 6.3, head: 'flat' };
	wall(c, [JUT[0], 0, JUT[1], y], [door], WALL, { glass: OAK, deep: 0.8 });
	joints(c, [JUT[0], floor, JUT[1], y], [door], WALL);
	surround(c, door, 0.5, 0.16, TRIM, false);
	box(c, [MID, floor + 6.95, 0.3], [4.9, 0.34, 0.6], TRIM, 'n');
	const step = (to - from - 1.7) / 7;
	for (const i of [0, 1, 2, 5, 6, 7]) leafed(c, from + 0.85 + i * step, floor, 0.95, order);
}

/** A Corinthian pilaster: half of a capital shows in front of the wall. */
function leafed(c: Clay, x: number, y: number, w: number, h: number): void {
	pilaster(c, x, y, w, h - w * 1.15, 0.2, TRIM);
	if (c.detail)
		c.at(x, y, 0.02, 0, () => capital(c, w * 0.46, h - w * 1.15, w * 1.15, TRIM), [1, 1, 0.42]);
	else box(c, [x, y + h - w * 1.15, 0.18], [w * 1.3, w * 1.15, 0.36], TRIM, 'n');
}

/** Bavaria hands out wreaths; architects, painters and sculptors come to her from both sides. */
function bavaria(c: Clay, y: number): void {
	if (!c.detail) {
		crowd(c, [MID, y, 0.12], [10.6, 3.3], MARBLE);
		return;
	}
	statue(c, [MID, y, 0.42], 3, MARBLE, { arms: 1, stout: 1.3 });
	for (const s of [1, -1] as const) {
		const row: [number, number, 0 | 1 | 2][] = [
			[1.6, 2.5, s > 0 ? 1 : 0],
			[2.8, 2.3, 2],
			[4, 2, s > 0 ? 0 : 1],
			[6.3, 1.5, 1]
		];
		for (const [x, h, arms] of row)
			statue(c, [MID + s * x, y, 0.4], h, MARBLE, { lean: s, arms, turn: -s * 0.5, stout: 1.25 });
		seated(c, [MID + s * 5.2, y, 0.35], 1.75, MARBLE, -s * 0.9);
		seated(c, [MID + s * 7.4, y, 0.35], 1.25, MARBLE, -s * 0.9);
		lying(c, [MID + s * 8.9, y, 0.4], 1.35, s, MARBLE);
	}
}

/** The high base with its mouldings. */
const FOOT: V2[] = [
	[0.42, -1.2],
	[0.42, 0.5],
	[0.3, 0.62],
	[0.3, 2.45],
	[0.42, 2.6],
	[0.42, 2.88],
	[0, 3]
];

type Gate = { x: number; wide: number; high: number };

/** A wall between pilasters on the high base: a framed blind window in every bay, no glass. */
function wing(c: Clay, w: number, bays: number, way?: Gate, deep = 11): void {
	const bay = w / bays;
	const niches: Hole[] = Array.from({ length: bays }, (_, i) => ({
		x: (i + 0.5) * bay,
		y: 4.9,
		w: 1.9,
		h: 4.1,
		head: 'flat',
		fill: { glass: c.detail ? HOLLOW : dim(HOLLOW, 0.7), deep: 0.5 }
	}));
	wall(
		c,
		[0, -1, w, EAVES],
		way ? [...niches, passage(way.x, way.wide, way.high, deep)] : niches,
		WALL
	);
	joints(c, [0, 3, w, EAVES - 2], niches, WALL);
	for (const o of niches) shrine(c, o.x, o.y, { w: o.w, h: o.h, stone: TRIM });
	for (let i = 0; i <= bays; i++) {
		const x = Math.min(Math.max(i * bay, 0.6), w - 0.6);
		leafed(c, x, 3, 0.95, EAVES - 3 - 2);
	}
	footing(c, w, FOOT, STONE, way);
	beam(c, [0, w], EAVES - 2, 2, TRIM, { out: 0.6, proud: 0.2 });
}

function outside(c: Clay): void {
	const [from, to] = JUT;
	c.along([0, 0], [from, 0], 0, (w) => wing(c, w, 3));
	c.along([to, 0], [WIDE, 0], 0, (w) => wing(c, w, 3));
	c.along([WIDE, 0], [WIDE, -DEEP], 0, (w) => wing(c, w, 4, { ...WAYS.west, x: -WAYS.west.z }, 12));
	c.along([0, -DEEP], [0, 0], 0, (w) => wing(c, w, 4, { ...WAYS.east, x: w + WAYS.east.z }, 10.2));
	c.along([WIDE, -DEEP], [0, -DEEP], 0, (w) => {
		const { x, wide, high } = WAYS.back;
		const gate = passage(w - x, wide, high, 4.2);
		const windows = Array.from({ length: 24 }, (_, i): Hole => {
			const [up, at] = [i % 2, ((i - (i % 2)) / 2 + 0.5) * (w / 12)];
			return { x: at, y: up ? 6.6 : 1.7, w: 1.7, h: up ? 3.4 : 2.5, head: 'flat' };
		}).filter((o) => o.y > 4 || Math.abs(o.x - gate.x) > 2.6);
		wall(c, [0, -1, w, EAVES], [gate, ...windows], PLASTER, CASEMENT);
		clearPanes(c, windows, 0.3, true);
		beam(c, [0, w], EAVES - 1.2, 1.2, TRIM, { out: 0.4 });
	});
}

function courts(c: Clay): void {
	const { east, west, back } = WAYS;
	COURTS.forEach(([x0, z0, x1, z1], k) => {
		const ring: V2[] = [
			[x0, z0],
			[x0, z1],
			[x1, z1],
			[x1, z0]
		];
		ring.forEach((a, i) =>
			c.along(ring[(i + 1) % 4]!, a, 0, (w) => {
				const ways: Hole[] = [];
				if (!k && i === 0) ways.push(passage(z1 - east.z, east.wide, east.high, 0.2));
				if (k && i === 2) ways.push(passage(west.z - z0, west.wide, west.high, 0.2));
				if (!k && i === 3) ways.push(passage(back.x - x0, back.wide, back.high, 0.2));
				const windows: Hole[] = [0.2, 0.5, 0.8].flatMap((t): Hole[] =>
					[1.4, 6.4].map((y): Hole => ({ x: t * w, y, w: 1.7, h: 3.2, head: 'flat' }))
				);
				const free = windows.filter((o) =>
					ways.every((p) => o.y > 4 || Math.abs(o.x - p.x) > (o.w + p.w) / 2 + 0.2)
				);
				wall(c, [0, -1, w, EAVES], [...free, ...ways], PLASTER, CASEMENT);
				clearPanes(c, free, 0.3);
			})
		);
	});
}

/** The roofs: a low ridge along the whole house, the court's four sides sloping down to it. */
function roofs(c: Clay): void {
	const y = EAVES;
	const [a, b] = COURTS;
	const [z0, z1] = [-22.33, -11.6];
	gable(c, [0, z1, WIDE, 0], y, 2, ROOF, { hips: [5, 5], over: 0.1 });
	gable(c, [0, -DEEP, WIDE, z0], y, 0.7, ROOF, { hips: [2, 2], over: 0 });
	for (const [x0, x1] of [
		[0, a[0]],
		[a[2], b[0]],
		[b[2], WIDE]
	] as const)
		cap(
			c,
			[
				[x0, z1],
				[x1, z1],
				[x1, z0],
				[x0, z0]
			],
			y,
			ROOF
		);
}

/** Seen from the air a white band lies behind the front: milky glass over the halls on both sides. */
function skylights(c: Clay): void {
	const y = (z: number) => EAVES + 0.02 + 2 * (1 - Math.abs(z + 5.9) / 5.7);
	const [z0, z1] = [-11, -7.2];
	const band = (x0: number, x1: number, up: number, tone: Skin) =>
		c.flat(
			[
				[x1, y(z0) + up, z0],
				[x0, y(z0) + up, z0],
				[x0, y(z1) + up, z1],
				[x1, y(z1) + up, z1]
			],
			tone
		);
	for (const [from, to] of [
		[5.6, 20],
		[44.6, WIDE - 5.6]
	] as const) {
		band(from, to, 0.1, MILK);
		if (!c.detail) continue;
		const n = 12;
		for (let i = 0; i <= n; i++) {
			const x = from + ((to - from) * i) / n;
			band(x - 0.04, x + 0.04, 0.13, dim(ROOF, 0.8));
		}
	}
}

const make: Famous['model']['make'] = (c, ground) => {
	const y = ground(...onMap(FRONT, MID, 6));
	c.flood = { ground: y, reach: 26, level: 0.8 };
	c.along(...FRONT, y, () => {
		porch(c);
		outside(c);
		courts(c);
		roofs(c);
		skylights(c);
	});
};

export const antikensammlungen: Famous = {
	model: { name: 'Antikensammlungen', at: onMap(FRONT, 33.6, -10), reach: 41, near: 90, make },
	patch: {
		name: 'Antikensammlungen',
		ring: [onMap(FRONT, 26, 0), onMap(FRONT, 26, -20), onMap(FRONT, 41, -20), onMap(FRONT, 41, 0)],
		least: 1000
	}
};
