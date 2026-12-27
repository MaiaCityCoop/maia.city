// The Glyptothek, 1816-1830: Klenze's museum for sculpture. Four wings around a square court, an
// Ionic temple front towards the Koenigsplatz, and walls without a window: statues stand in niches.
// Metres along the front from west (x 0) to east (x 65.4), and z out over the square.
import type { Clay, V2 } from '../kit/clay';
import { pediment, pilaster } from '../kit/classic';
import { onMap } from '../kit/fort';
import { type Glazing, type Opening, surround, wall } from '../kit/openings';
import { box, cap, cornice, gable, moulding } from '../kit/shapes';
import { DARK, dim, OAK, PANES, skin } from '../kit/skins';
import type { Famous } from './index';
import { beam, coffers, footing, girder, shrine, steps } from './kit-frieze';
import { crowd } from './kit-far';
import { clearPanes, joints } from './kit-joints';
import { lying, palmette, seated, statue } from './kit-statue';
import { crest, ionic } from './kit-temple';

/** Large blocks for steps and hidden walls; the walls one sees are smooth, with fine joints. */
const STONE = { ...skin('ashlar', 0xd6cdb9), span: 5.2 };
const WALL = skin('plain', 0xd3cab4);
const TRIM = skin('plain', 0xd4cbb7);
const MARBLE = skin('plain', 0xd3ccbd);
const FIELD = skin('plain', 0xb2a897);
const HOLLOW = skin('plaster', 0xb5ac9b);
const ROOF = { ...skin('copper', 0xa0b7a4), span: 5.2 };
const BRICK = skin('brick', 0xb98d6c);

const FRONT: [V2, V2] = [
	[-763, -1001],
	[-702.8, -975.5]
];
const WIDE = 65.4;
const DEEP = 66.8;
const MID = WIDE / 2 - 0.4;
/** The temple front: from, to, how far out, its floor, its columns, its beam and its gable. */
const PORCH = { from: 19.95, to: 44.62, out: 4.46, floor: 1.1, order: 10.6, beam: 2.5, rise: 3.5 };
const EAVES = 12.6;
/** The court inside: x0, z0, x1, z1. */
const COURT = [13.8, -52.86, 50.3, -15.85] as const;
/** The way into it that the map leads through the west wing; its lintel lies under the niches. */
const WAY = { z: -50.51, wide: 3.42, high: 2.95 };

/** Eight Ionic columns, four more behind them, and a gable with Athena among the artists. */
function porch(c: Clay): void {
	const { from, to, out, floor, order, beam: high, rise } = PORCH;
	const y = floor + order;
	c.at(0, 0, out - 0.1, 0, () => steps(c, [from - 0.4, to + 0.4], floor, 4, 0.42, STONE));
	box(c, [MID, -1, (out - 3.4) / 2], [to - from + 0.8, 1 + floor, out + 3.4], STONE, 'n down');
	const step = (to - from - 1.7) / 7;
	for (let i = 0; i < 8; i++) {
		ionic(c, [from + 0.85 + i * step, floor, out - 0.75], 0.58, order, TRIM);
		// Twelve in all: four stand in a second row, where the wall opens to the vestibule.
		if (i > 1 && i < 6) ionic(c, [from + 0.85 + i * step, floor, -0.5], 0.58, order, TRIM);
	}
	c.at(0, 0, out - 0.2, 0, () => {
		beam(c, [from, to], y, high, TRIM, { out: 0.7 });
		pediment(c, [from - 0.1, to + 0.1], y + high, rise, TRIM, {
			out: 0.75,
			field: c.detail ? FIELD : dim(FIELD, 0.65),
			deep: 22,
			roof: ROOF
		});
		crest(c, [MID, y + high], (to - from) / 2 + 0.1, rise, [-22, 0.73], ROOF);
		athena(c, y + high + 0.1);
	});
	for (const s of [0, 1]) {
		const x = s ? to : from;
		const p: V2 = [x, s ? out - 0.2 : -17.6];
		const q: V2 = [x, s ? -17.6 : out - 0.2];
		c.along(p, q, 0, (w) => {
			beam(c, [0, w], y, high, TRIM, { out: 0.7 });
			wall(c, [s ? 4.3 : 0, EAVES - 2.2, s ? w : w - 4.3, y], [], STONE);
		});
	}
	c.along([to, -17.6], [from, -17.6], 0, (w) =>
		c.at(0, 0, 0, 0, () => {
			wall(c, [0, EAVES - 0.5, w, y + high], [], STONE);
			pediment(c, [0, w], y + high, rise, TRIM, { out: 0.4, field: STONE });
		})
	);
	for (const s of [-1, 1]) palmette(c, [MID + s * 12.6, y + high + 0.2, out + 0.2], 1.3, MARBLE);
	palmette(c, [MID, y + high + rise + 0.7, out + 0.2], 1.8, MARBLE);
	vestibule(c);
}

const smooth = (
	c: Clay,
	rect: readonly [number, number, number, number],
	holes: Opening[],
	how: Glazing = {}
): void => {
	wall(c, rect, holes, WALL, how);
	joints(c, rect, holes, WALL);
};

/** What one sees between the columns: the wall opens, and in the shade behind stands the door. */
function vestibule(c: Clay): void {
	const { from, to, out, floor, order } = PORCH;
	const y = floor + order + 0.85;
	const [a, b, back] = [MID - 8.1, MID + 8.1, -4.6];
	const low = y - 0.85;
	girder(c, [from + 0.05, to - 0.05], low, 0.9, [out - 1.2, out - 0.24], TRIM);
	girder(c, [a, b], low, 0.9, [-0.95, -0.05], TRIM);
	for (const x of [from + 0.5, to - 0.5])
		girder(c, [x - 0.45, x + 0.45], low, 0.9, [0, out - 1.2], TRIM);
	coffers(c, [from, -0.2, to, out - 0.3], y, 1.5, TRIM, dim(FIELD, 0.9));
	coffers(c, [a, back, b, -0.2], y, 1.5, TRIM, dim(FIELD, 0.8));
	c.flat(
		[
			[a, floor, 0],
			[b, floor, 0],
			[b, floor, back],
			[a, floor, back]
		],
		STONE
	);
	for (const [x0, x1] of [
		[from, a],
		[b, to]
	] as const) {
		smooth(c, [x0, 0, x1, y], []);
		for (const x of [x0 + 0.62, x1 - 0.62]) pilaster(c, x, floor, 1.1, order, 0.22, TRIM);
	}
	c.along([a, 0], [a, back], 0, (w) => smooth(c, [0, floor, w, y], []));
	c.along([b, back], [b, 0], 0, (w) => smooth(c, [0, floor, w, y], []));
	c.at(0, 0, back, 0, () => {
		const door: Opening = { x: MID, y: floor, w: 3.4, h: 6.9, head: 'flat' };
		smooth(c, [a, floor, b, y], [door], { glass: OAK, deep: 0.9 });
		surround(c, door, 0.55, 0.16, TRIM, false);
		box(c, [MID, floor + 7.65, 0.3], [5.4, 0.36, 0.6], TRIM, 'n');
	});
}

/** Athena in the middle, and to both sides those who mould, cast, carve and paint. */
function athena(c: Clay, y: number): void {
	if (!c.detail) {
		crowd(c, [MID, y, 0.12], [11.4, 3.3], MARBLE);
		return;
	}
	statue(c, [MID, y, 0.42], 2.95, MARBLE, { arms: 2, stout: 1.2 });
	const row: [number, number, 'sits' | 'stands'][] = [
		[1.9, 2.5, 'sits'],
		[3.5, 2.05, 'stands'],
		[4.9, 1.95, 'sits'],
		[6.4, 1.5, 'stands'],
		[7.8, 1.35, 'sits']
	];
	for (const [x, h, how] of row)
		for (const s of [1, -1] as const)
			if (how === 'sits') seated(c, [MID + s * x, y, 0.4], h, MARBLE, -s * 0.8);
			else
				statue(c, [MID + s * x, y, 0.4], h, MARBLE, { lean: s, arms: s > 0 ? 1 : 0, stout: 1.2 });
	for (const s of [1, -1] as const) lying(c, [MID + s * 9.3, y, 0.4], 1.35, s, MARBLE);
}

/** A windowless wall with `at` as the middles of its niches; the statues are the real count. */
function gallery(c: Clay, w: number, at: readonly number[], way?: number): void {
	const niches = at.map((x): Opening & { fill: object } => ({
		x,
		y: 3.1,
		w: 1.75,
		h: 4.3,
		head: 'flat',
		fill: { glass: c.detail ? HOLLOW : dim(HOLLOW, 0.5), deep: 0.75 }
	}));
	const holes = way
		? [
				...niches,
				{
					x: way,
					y: 0,
					w: WAY.wide,
					h: WAY.high,
					head: 'flat' as const,
					fill: { through: true, deep: 13.8 }
				}
			]
		: niches;
	wall(c, [0, -1, w, EAVES], holes, WALL);
	joints(c, [0, 1.45, w, EAVES - 2.1], holes, WALL);
	at.forEach((x, i) =>
		shrine(c, x, 3.1, {
			w: 1.75,
			h: 4.3,
			stone: TRIM,
			marble: MARBLE,
			pose: { fine: true, lean: i % 2 ? 1 : -1, arms: ((i * 2 + at.length) % 3) as 0 | 1 | 2 }
		})
	);
	const foot: V2[] = [
		[0.3, -1],
		[0.3, 0.9],
		[0.12, 1.15],
		[0.12, 1.4],
		[0, 1.45]
	];
	footing(c, w, foot, TRIM, way ? { x: way, wide: WAY.wide } : undefined);
}

/** The four outer walls, each closed by broad corner pilasters and one beam all the way round. */
function outside(c: Clay): void {
	const { from, to } = PORCH;
	const corner = (x: number) => pilaster(c, x, 1.1, 1.3, EAVES - 3.1, 0.24, TRIM);
	const crown = (w: number) => beam(c, [0, w], EAVES - 2.1, 2.1, TRIM, { out: 0.6, proud: 0.05 });
	for (const [a, b] of [
		[0, from],
		[to, WIDE]
	] as const)
		c.along([a, 0], [b, 0], 0, (w) => {
			gallery(
				c,
				w,
				[0.21, 0.5, 0.79].map((t) => t * w)
			);
			corner(a ? w - 0.8 : 0.8);
			crown(w);
		});
	const six = (w: number) => Array.from({ length: 6 }, (_, i) => w * (0.1 + 0.16 * i));
	c.along([WIDE, 0], [WIDE, -DEEP], 0, (w) => {
		gallery(c, w, six(w));
		for (const x of [0.8, w - 0.8]) corner(x);
		crown(w);
	});
	c.along([0, -DEEP], [0, 0], 0, (w) => {
		gallery(c, w, six(w), w + WAY.z);
		for (const x of [0.8, w - 0.8]) corner(x);
		crown(w);
	});
	c.along([WIDE, -DEEP], [0, -DEEP], 0, (w) => {
		gallery(c, w, []);
		for (const x of [0.8, w / 2 - 8, w / 2 + 8, w - 0.8]) corner(x);
		crown(w);
	});
	back(c);
}

/** The porch at the back, where the king's carriage drove up. */
function back(c: Clay): void {
	const [a, b, z] = [27.58, 37.7, 5.4];
	c.at(0, 0, -DEEP, Math.PI, () => {
		const ring: V2[] = [
			[-b, 0],
			[-b, z],
			[-a, z],
			[-a, 0]
		];
		for (let i = 0; i < 3; i++)
			c.along(ring[i]!, ring[i + 1]!, 0, (w) => {
				const holes: Opening[] = i === 1 ? [{ x: w / 2, y: 0.4, w: 3.2, h: 6, head: 'flat' }] : [];
				wall(c, [0, -1, w, 9.4], holes, WALL, { glass: OAK, deep: 0.7 });
				joints(c, [0, 0, w, 7.6], holes, WALL);
				for (const x of [0.6, w - 0.6]) pilaster(c, x, 0, 1.1, 7.6, 0.2, TRIM);
				beam(c, [0, w], 7.6, 1.8, TRIM, { out: 0.5 });
			});
		cap(c, [...ring].reverse(), 9.4, ROOF);
	});
}

/** The court, rebuilt in plain brick after the war, with tall windows into the halls. */
function court(c: Clay): void {
	const [x0, z0, x1, z1] = COURT;
	const ring: V2[] = [
		[x0, z0],
		[x0, z1],
		[x1, z1],
		[x1, z0]
	];
	ring.forEach((a, i) =>
		c.along(ring[(i + 1) % 4]!, a, 0, (w) => {
			const way = i === 0 ? z1 - WAY.z : 0;
			const holes = Array.from({ length: 5 }, (_, k): Opening & { fill?: object } => ({
				x: ((k + 0.5) * w) / 5,
				y: 1,
				w: 4,
				h: 7.4,
				head: 'round'
			})).filter((o) => !way || Math.abs(o.x - way) > 4);
			if (way)
				holes.push({
					x: way,
					y: 0,
					w: WAY.wide,
					h: WAY.high,
					head: 'flat',
					fill: { through: true, deep: 0.3 }
				});
			wall(c, [0, -1, w, EAVES - 1], holes, BRICK, {
				glass: PANES,
				lights: 3,
				bars: [0.34, 0.7],
				frame: DARK,
				deep: 0.5
			});
			clearPanes(
				c,
				holes.filter((o) => !o.fill),
				0.5
			);
			moulding(
				c,
				[
					[0, 0],
					[w, 0]
				],
				EAVES - 1.4,
				cornice(0.35, 0.6),
				TRIM,
				false
			);
		})
	);
}

/** Low copper roofs over the four wings, hipped at the corners. */
function roofs(c: Clay): void {
	const [x0, z0, x1, z1] = COURT;
	const y = EAVES - 0.1;
	const rise = 2.5;
	const out: V2[] = [
		[0, 0],
		[0, -DEEP],
		[WIDE, -DEEP],
		[WIDE, 0]
	];
	const inner: V2[] = [
		[x0, z1],
		[x0, z0],
		[x1, z0],
		[x1, z1]
	];
	const ridge = out.map(([x, z], i): V2 => [(x + inner[i]![0]) / 2, (z + inner[i]![1]) / 2]);
	for (let i = 0; i < 4; i++) {
		const j = (i + 1) % 4;
		const [a, b, p, q, m, n] = [out[i]!, out[j]!, ridge[i]!, ridge[j]!, inner[i]!, inner[j]!];
		c.flat(
			[
				[b[0], y, b[1]],
				[a[0], y, a[1]],
				[p[0], y + rise, p[1]],
				[q[0], y + rise, q[1]]
			],
			ROOF
		);
		c.flat(
			[
				[m[0], y - 0.9, m[1]],
				[n[0], y - 0.9, n[1]],
				[q[0], y + rise, q[1]],
				[p[0], y + rise, p[1]]
			],
			ROOF
		);
	}
	gable(c, [WIDE / 2 - 9, -DEEP + 2, WIDE / 2 + 9, -DEEP + 12], y, 3, ROOF, {
		hips: [3, 3],
		over: 0.2
	});
}

const make: Famous['model']['make'] = (c, ground) => {
	const y = ground(...onMap(FRONT, MID, 6));
	c.flood = { ground: y, reach: 26, level: 0.8 };
	c.along(...FRONT, y, () => {
		porch(c);
		outside(c);
		court(c);
		roofs(c);
	});
};

export const glyptothek: Famous = {
	model: { name: 'Glyptothek', at: onMap(FRONT, 32.7, -34), reach: 51, near: 90, make },
	patch: {
		name: 'Glyptothek',
		ring: [onMap(FRONT, 18, 1), onMap(FRONT, 18, -40), onMap(FRONT, 47, -40), onMap(FRONT, 47, 1)],
		least: 400
	}
};
