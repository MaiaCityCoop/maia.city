// The south end of the museum: the hall with the tall pillars, the entrance of ribbed glass before
// it, and the black terrace that hangs over the river. Outlines are the map's, everything else is
// read from a photograph of May 2025. The banners of that year are left out.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { lamplit, type Opening, wall } from '../../landmarks/kit/openings';
import { box, cap, moulding, outward } from '../../landmarks/kit/shapes';
import { DARK, dim, PANES, skin } from '../../landmarks/kit/skins';
import { type Face, house, lid, type Rect, ringOf, walls } from './kit';

const STONE = skin('plaster', 0xcbc5b6);
const SMOOTH = skin('plain', 0xcfc9ba);
const SLATE = skin('tiles', 0x3a3b3e);
const IRON = skin('plain', 0x2b2d30);
/** The bands around the glass, brushed steel. */
const BAND = skin('plain', 0x80868a);
const GLASS = skin('plain', 0xc6d0cb);
const FOOT = -3;

/** Panes so tall and so far back that by day they are only dark. */
const SHADE = dim(DARK, 2.2);

/** The street here lies this much below the museum's own floor, by the terrain. */
const GROUND = -1.25;

/** The hall: pillars from the ground to the eaves, and dark glass between them in three tiers. */
export function pillared(c: Clay): void {
	const rect: Rect = [-54.4, 141.4, -21.4, 194.9];
	const [x0, , , z1] = rect;
	const eaves = 12.6;
	const tall: Face = {
		stone: STONE,
		trim: SMOOTH,
		every: 4.25,
		fill: {
			glass: SHADE,
			lights: 2,
			bars: [0.34, 0.67],
			frame: skin('plain', 0x6a7074),
			deep: 0.9
		},
		rows: [{ y: -0.9, w: 2.6, h: 12, head: 'flat' }],
		leave: [0]
	};
	house(c, rect, FOOT, eaves, tall, { rise: 5.6, skin: SLATE, over: 0.75, hips: 14 });
	// The first bays beside the entrance are closed.
	const long = rect[2] - x0;
	c.at(x0, 0, z1, 0, () => {
		const holes = Array.from({ length: 6 }, (_, k) => ({
			...{ x: 9.4 + k * 4.25, y: -0.9 },
			...{ w: 2.6, h: 12, head: 'flat' as const }
		}));
		wall(c, [0, FOOT, long, eaves], holes, STONE, tall.fill);
		if (c.detail) for (const o of holes) for (let k = 0; k < 3; k++) sheetOfGlass(c, o, k);
	});
}

/** One tier of plate glass: one clear corner of the picture of a window, without its bars. */
function sheetOfGlass(c: Clay, o: Opening, tier: number): void {
	const [y0, y1] = [o.y + (o.h * tier) / 3, o.y + (o.h * (tier + 1)) / 3];
	const [l, r, z] = [o.x - o.w / 2, o.x + o.w / 2, -0.87];
	const at: V3[] = [
		[l, y0, z],
		[r, y0, z],
		[r, y1, z],
		[l, y1, z]
	];
	const uv: V2[] = [
		[0.22, 0.4],
		[0.44, 0.4],
		[0.44, 0.66],
		[0.22, 0.66]
	];
	c.flat(at, lamplit(c, dim(PANES, 0.7), { ...o, y: y0 }), { uv });
}

/** The entrance's outline, corner by corner as the map has it, with its two round ends. */
const RING: readonly V2[] = outward([
	[-63.2, 164.1],
	[-63, 163],
	[-62.6, 162.4],
	[-61.9, 161.9],
	[-61.3, 161.7],
	[-57, 161.4],
	[-54.5, 161.3],
	[-54.5, 197.1],
	[-55.8, 197.1],
	[-56.7, 197.4],
	[-57.5, 198.6],
	[-58.2, 199.7],
	[-58.7, 200.5],
	[-59, 201.1],
	[-59.4, 201.6],
	[-59.9, 201.8],
	[-60.6, 201.8],
	[-61.1, 201.5],
	[-61.4, 201.1]
]);
/** Where the three bands of glass meet, over the pavement: from the photograph. */
const BANDS = [GROUND, 2.1, 6.4, 11.1] as const;

/** Light behind and before the glass at a place along the front: broad clouds of it, a staircase
 * that shows through as a dim slant, and panes that were made on another day. */
function shine(along: number, rib: number, seed: number): number {
	const pick = (v: number) => {
		const w = Math.sin(v * 12.9898 + seed * 78.233) * 43758.5453;
		return w - Math.floor(w);
	};
	const broad =
		Math.sin(along * 0.31 + seed * 1.7) * 0.5 + Math.sin(along * 0.83 + seed * 4.1) * 0.3;
	const pane = pick(Math.floor(rib / 5) + 90);
	return (
		(0.94 + 0.06 * broad + 0.07 * (pick(rib) - 0.5)) * (pane > 0.88 ? 0.92 : 0.97 + 0.05 * pane)
	);
}

/** One stripe of ribbed glass after the other; no two hold quite the same light. */
function ribbed(c: Clay, long: number, y0: number, y1: number, seed: number): void {
	const n = c.detail ? Math.max(Math.round(long / 0.42), 1) : Math.max(Math.round(long / 7), 1);
	const bulge = c.detail ? 0.045 : 0;
	// Floors and what stands on them darken the foot of each band; its head takes the sky.
	const levels = [0, 0.16, 0.5, 1];
	const tones = [0.72, 0.92, 1, 1.08];
	const face = (p: number, zp: number, q: number, zq: number, light: number) => {
		for (let k = 1; k < levels.length; k++) {
			const [a, b] = [levels[k - 1]!, levels[k]!].map((t) => y0 + (y1 - y0) * t) as V2;
			const [low, high] = [tones[k - 1]! * light, tones[k]! * light];
			c.flat(
				[
					[p, a, zp],
					[q, a, zq],
					[q, b, zq],
					[p, b, zp]
				],
				GLASS,
				{ shade: [low, low, high, high] }
			);
		}
	};
	for (let i = 0; i < n; i++) {
		const [a, b] = [(i * long) / n, ((i + 1) * long) / n];
		const [mid, light] = [(a + b) / 2, shine(a, i, seed)];
		if (!bulge) face(a, 0, b, 0, light);
		else {
			// The hollow between two ribs holds less light than their backs.
			face(a, 0, mid, bulge, light * 1.03);
			face(mid, bulge, b, 0, light * 0.94);
		}
		if (c.detail && i % 10 === 0 && i > 0)
			box(c, [a, y0, 0.01], [0.035, y1 - y0, 0.05], BAND, 'n down');
	}
}

export function pavilion(c: Clay): void {
	RING.forEach((a, i) => {
		const b = RING[(i + 1) % RING.length]!;
		// The side against the hall is nobody's to see.
		if (a[0] > -54.6 && b[0] > -54.6) return;
		c.along(a, b, 0, (long) => {
			for (let k = 0; k < 3; k++) ribbed(c, long, BANDS[k]!, BANDS[k + 1]!, i * 3 + k);
			box(c, [long / 2, FOOT, 0], [long, GROUND - FOOT + 0.1, 0.1], IRON, 'down');
			if (long < 20) return;
			// Slots in the upper band, where the stairs look out over the river.
			for (const x of [long * 0.62, long * 0.62 + 1.5, long * 0.62 + 3])
				box(c, [x, BANDS[2] + 0.3, 0], [0.55, BANDS[3] - BANDS[2] - 0.3, 0.14], IRON, 'n down');
		});
	});
	for (const y of BANDS.slice(1))
		moulding(
			c,
			RING,
			y - 0.16,
			[
				[0, 0],
				[0.14, 0.02],
				[0.14, 0.26],
				[0, 0.28]
			],
			BAND
		);
	lid(c, RING, BANDS[3] + 0.2, skin('plain', 0x55585a));
	// The way in: a dark recess in the lowest band of the south side.
	c.along([-57.2, 197.9], [-54.6, 197.3], 0, (w) =>
		box(c, [w / 2, GROUND, 0.1], [w, 3.1, 0.3], dim(PANES, 0.35), 'n down')
	);
	if (!c.detail) return;
	const rail = RING.map(([x, z]): V2 => [-58.5 + (x + 58.5) * 0.86, 181 + (z - 181) * 0.97]);
	rail.forEach((a, i) =>
		c.along(a, rail[(i + 1) % rail.length]!, 0, (long) => {
			box(c, [long / 2, BANDS[3] + 1.2, 0], [long, 0.05, 0.05], IRON, 'none');
			for (let x = 0; x < long; x += 2)
				box(c, [x, BANDS[3] + 0.2, 0], [0.05, 1, 0.05], IRON, 'down');
		})
	);
}

/** The terrace: a black tray on brackets, out over the wall of the river. */
export function terrace(c: Clay): void {
	const [x0, x1, z0, z1] = [-69.6, -62.6, 132, 205];
	const long = z1 - z0;
	const mid: V3 = [(x0 + x1) / 2, GROUND - 0.35, (z0 + z1) / 2];
	box(c, mid, [x1 - x0, 0.42, long], IRON, 'none', skin('planks', 0x6d655b));
	// Solid along the river, open bars where one steps out.
	box(c, [x0 + 0.06, GROUND - 0.55, mid[2]], [0.12, 1.75, long], IRON, 'none');
	box(c, [mid[0], GROUND + 1, z0 + 0.05], [x1 - x0, 0.1, 0.1], IRON, 'none');
	box(c, [mid[0], GROUND + 1, z1 - 0.05], [x1 - x0, 0.1, 0.1], IRON, 'none');
	if (!c.detail) return;
	for (const z of [z0 + 0.05, z1 - 0.05])
		for (let x = x0 + 0.14; x < x1; x += 0.14)
			box(c, [x, GROUND, z], [0.02, 1.02, 0.04], IRON, 'up down');
	for (let z = z0 + 3; z < z1; z += 6)
		box(c, [x0 + 2.6, GROUND - 0.95, z], [5, 0.6, 0.25], dim(DARK, 1.5), 'up');
}

/** Two storeys of slim windows along the river, between the tower and the hall. */
export function range(c: Clay): void {
	const face: Face = {
		stone: STONE,
		trim: SMOOTH,
		every: 2.15,
		fill: { glass: PANES, lights: 2, bars: [0.5], thin: true },
		rows: [
			{ y: 1.6, w: 0.95, h: 5.6, head: 'flat' },
			{ y: 10.2, w: 0.95, h: 2.5, head: 'flat' }
		],
		blind: [0, 1, 2]
	};
	house(c, [-52.4, 98.2, -36.9, 132.2], FOOT, 14.6, face, { rise: 4.6, skin: SLATE, over: 0.6 });
	moulding(
		c,
		ringOf([-52.4, 98.2, -36.9, 132.2]),
		8.7,
		[
			[0, 0],
			[0.12, 0.1],
			[0.12, 0.3],
			[0, 0.4]
		],
		SMOOTH
	);
	walls(c, ringOf([-52.4, 131.9, -36.9, 141.6]), [FOOT, 9.5], { stone: STONE });
	cap(c, ringOf([-52.4, 131.9, -36.9, 141.6]), 9.5, SLATE);
}
