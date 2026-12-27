// The Oberpollinger, 1904-1905 by Max Littmann: a department store that had to look like three old
// town houses. Three steep gables of grey shell limestone, two ships and a figure on their tips.
import type { Clay, V2, V3 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { balustrade, lump } from '../kit/ornament';
import { box, cornice, gable, ledge } from '../kit/shapes';
import { COPPER, dim, PANES, type Skin, skin } from '../kit/skins';
import type { Famous } from '.';
import { awning, type Hole, lid, oblong, pier, pierced, run } from './kit-neuhauser';
import { dressed } from './kit-neuhauser-fit';
import { backWalls, storeTop } from './oberpollinger-back';
import { downpipe, flowers, gridded, shoulder } from './oberpollinger-dress';
import { end, slim } from './oberpollinger-end';
import { ship } from './oberpollinger-ship';
import { BACK, bow, guards, herald, LIME, lucarne, SMOOTH, TILES, UP } from './oberpollinger-tips';

const AWNING = skin('plain', 0x83897d);
const RISER = skin('plain', 0x35322d);
const FRAME = skin('plain', 0x4a4032);
const SHOP: Skin = { ...PANES, tint: [1.4, 1.05, 0.62] };

/** The street front from the corner of Herzog-Max-Strasse to the neighbour by the church. */
const FRONT: [V2, V2] = [
	[-611.2, -180.8],
	[-555.9, -161.3]
];

export type House = { from: number; to: number; kind: 'gable' | 'door' | 'link' | 'end' | 'slim' };
const HOUSES: readonly House[] = [
	{ from: 0, to: 12, kind: 'gable' },
	{ from: 12, to: 14.8, kind: 'link' },
	{ from: 14.8, to: 27.7, kind: 'door' },
	{ from: 27.7, to: 30.4, kind: 'link' },
	{ from: 30.4, to: 42.4, kind: 'gable' },
	{ from: 42.4, to: 50.8, kind: 'link' },
	{ from: 50.8, to: 55, kind: 'end' },
	{ from: 55, to: 58.6, kind: 'slim' }
];

const spread = (n: number, a: number, b: number, o: Omit<Opening, 'x'>): Hole[] =>
	Array.from({ length: n }, (_, i) => ({ ...o, x: a + ((i + 0.5) * (b - a)) / n }));

/** The arcade: piers of stone, the dark shop behind them, and a copper awning over it. */
function shops(c: Clay, { from, to, kind }: House): void {
	const w = to - from;
	const n = Math.max(Math.round(w / 4.2), 1);
	const holes = spread(n, from, to, { y: -0.6, w: w / n - 1.1, h: 4.9, head: 'flat' });
	pierced(c, oblong(from, -1.5, to, UP.shop), holes, LIME, {
		through: false,
		deep: 1.1,
		glass: RISER
	});
	for (const o of c.detail ? holes : []) {
		const door = kind === 'door' && Math.abs(o.x - (from + to) / 2) < 1;
		if (!door) {
			dressed(c, [o.x, 0.42, -0.72], o.w - 0.5, Math.round(o.w / 1.1));
			box(c, [o.x, -0.6, -0.6], [o.w, 1.02, 0.9], RISER, 'n down e w');
			box(c, [o.x, 3.35, -0.2], [o.w, 0.1, 0.08], FRAME, 'n e w');
			for (const x of [o.x - o.w / 2 + 0.05, o.x + o.w / 2 - 0.05])
				box(c, [x, 0.42, -0.2], [0.08, 3.9, 0.08], FRAME, 'n up down');
		}
		const pane = oblong(o.x - o.w / 2 + 0.08, 0.35, o.x + o.w / 2 - 0.08, 4.1);
		c.at(0, 0, -1.06, 0, () =>
			c.flat(
				pane.map(([x, y]): V3 => [x, door ? Math.max(y - 0.35, 0) : y, 0]),
				SHOP,
				{
					uv: door
						? [
								[0, 0],
								[2, 0],
								[2, 0.3],
								[0, 0.3]
							]
						: [
								[0.1, 0.05],
								[0.4, 0.05],
								[0.4, 0.3],
								[0.1, 0.3]
							]
				}
			)
		);
	}
	awning(c, from + 0.15, to - 0.15, UP.shop - 0.15, [1.7, 1.5], AWNING);
}

/** The first floor, one flat front for the whole house: windows in pairs. */
function firstFloor(c: Clay, { from, to, kind }: House): void {
	const [y0, y1] = [UP.shop, UP.first];
	const w = to - from;
	const window = { y: y0 + 1.05, h: 2.35, head: 'flat' as const };
	if (kind === 'door') {
		const holes = spread(6, from + 0.9, to - 0.9, { ...window, w: 1.15 });
		gridded(c, oblong(from, y0, to, y1), holes, LIME, SMOOTH);
		for (let i = 0; i <= 6; i++)
			pier(c, from + 0.9 + ((w - 1.8) * i) / 6, y0 + 0.6, 0.42, 3, 0.2, SMOOTH);
		box(c, [(from + to) / 2, y1 - 0.72, 0.1], [w - 1, 0.62, 0.2], dim(SMOOTH, 0.9), 'n');
		run(c, from, to, y1 - 0.05, cornice(0.45, 0.4), SMOOTH, 0.12);
		return;
	}
	const pairs = Math.max(Math.round(w / 4.6), 1);
	const holes = Array.from({ length: pairs }, (_, i) => from + ((i + 0.5) * w) / pairs).flatMap(
		(x) => (w < 4 ? [0] : [-0.82, 0.82]).map((d): Hole => ({ ...window, x: x + d, w: 1.15 }))
	);
	gridded(c, oblong(from, y0, to, y1), holes, LIME, SMOOTH);
	if (c.detail)
		for (const o of holes.filter((_, i) => i % 2 && i < holes.length - 1))
			lump(c, [o.x + 0.82 + (w / pairs - 3.28) / 2, y0 + 3.2, 0.05], [0.2, 0.3, 0.14], SMOOTH, 6);
	run(c, from, to, y1 - 0.3, ledge(0.22, 0.4), SMOOTH);
}

/** Two tall floors under the gable, with piers and sills that run through. */
function gableFloors(c: Clay, { from, to }: House): void {
	const mid = (from + to) / 2;
	const w = to - from;
	const floors = [UP.first, UP.second, UP.eaves] as const;
	for (const k of [0, 1] as const) {
		const [y0, y1] = [floors[k], floors[k + 1]!];
		const holes = [-1, 1].map(
			(s): Hole => ({ x: mid + s * w * 0.22, y: y0 + 0.95, w: 2.35, h: 2.95, head: 'flat' })
		);
		gridded(c, oblong(from, y0, to, y1), holes, LIME, SMOOTH);
		for (const x of [
			from + 0.55,
			mid - w * 0.36,
			mid - 0.32,
			mid + 0.32,
			mid + w * 0.36,
			to - 0.55
		])
			pier(c, x, y0 + 0.2, 0.62, y1 - y0 - 0.6, 0.16, SMOOTH);
		run(c, from, to, y0 + 0.55, ledge(0.12, 0.18), SMOOTH, 0.16);
		run(c, from, to, y1 - 0.45, ledge(0.26, 0.45), SMOOTH, 0.16);
	}
	run(c, from - 0.1, to + 0.1, UP.eaves - 0.1, cornice(0.55, 0.55), SMOOTH, 0.1);
	// The sides of the bay, where the wall beside it stands back.
	for (const [x, s] of [
		[from, -1],
		[to, 1]
	] as const)
		c.along([x, s < 0 ? -BACK : 0], [x, s < 0 ? 0 : -BACK], 0, (l) =>
			pierced(c, oblong(0, UP.first, l, UP.eaves + 0.4), [], LIME)
		);
}

/** The steep gable: four lights under a flat bow, two small ones above, and the roof behind it. */
function top(c: Clay, { from, to }: House): void {
	const mid = (from + to) / 2;
	const y = UP.eaves + 0.4;
	const half = (to - from) / 2;
	const rise = UP.tip - y;
	const lights = [-1.72, -0.57, 0.57, 1.72].map(
		(d): Hole => ({ x: mid + d, y: y + 0.55, w: 0.82, h: Math.abs(d) < 1 ? 2 : 1.7, head: 'flat' })
	);
	const small = [-0.42, 0.42].map(
		(d): Hole => ({ x: mid + d, y: y + 4.5, w: 0.56, h: 1.35, head: 'flat' })
	);
	const edge: V2[] = [
		[from, y],
		[to, y],
		[mid, UP.tip]
	];
	gridded(c, edge, [...lights, ...small], LIME, SMOOTH);
	bow(c, mid, y + 2.55, 2.75, 0.75);
	bow(c, mid, y - 0.12, 3.1, 0.5);
	const over = 0.35;
	// The house at the corner runs deeper down the side street than the others.
	const back = from ? -9 : -20;
	const slope = Math.hypot(half, rise);
	guards(c, mid, half, [y, UP.tip], -back);
	for (const s of [-1, 1]) {
		const foot: V2 = [mid + s * (half + over), y - (over * rise) / half];
		const face = (points: V3[], stone: Skin) => c.flat(s > 0 ? points : points.reverse(), stone);
		face(
			[
				[foot[0], foot[1], 0.3],
				[foot[0], foot[1], back],
				[mid, UP.tip, back],
				[mid, UP.tip, 0.3]
			],
			TILES
		);
		// The raking edge: a dark strip of copper, and a moulding of stone under it.
		const [nx, ny] = [(s * rise) / slope, half / slope];
		const line = (d: number, z: number): [V3, V3] => [
			[foot[0] - nx * d, foot[1] - ny * d, z],
			[mid, UP.tip - (d * slope) / half, z]
		];
		const strip = ([a, b]: [V3, V3], [p, q]: [V3, V3], stone: Skin) =>
			face([a, b, q, p].reverse(), stone);
		strip(line(-0.02, 0.32), line(0.16, 0.32), dim(COPPER, 0.35));
		strip(line(0.16, 0.24), line(0.5, 0.24), SMOOTH);
		if (c.detail) strip(line(0.5, 0.24), line(0.5, 0), dim(SMOOTH, 0.7));
		if (c.detail) strip(line(0.62, 0.1), line(0.8, 0.1), SMOOTH);
	}
}

/** The walls between the gables: they stand back behind a balcony full of geraniums. */
function link(c: Clay, { from, to }: House): void {
	const w = to - from;
	const groups = Math.max(Math.round(w / 5), 1);
	const lights = w > 4 ? 3 : 1;
	const holes = Array.from({ length: groups }, (_, i) => from + ((i + 0.5) * w) / groups).flatMap(
		(x) => {
			const d = Array.from({ length: lights }, (_, k) => (k - (lights - 1) / 2) * 1.42);
			return d.flatMap((u): Hole[] => [
				{ x: x + u, y: UP.first + 1.2, w: 1.02, h: 2, head: 'flat' },
				{ x: x + u, y: UP.second + 0.6, w: 1.02, h: 3, head: 'flat' }
			]);
		}
	);
	c.at(0, 0, -BACK, 0, () => {
		gridded(c, oblong(from, UP.first, to, UP.eaves + 0.3), holes, LIME, SMOOTH);
		for (let i = 0; i <= groups; i++) {
			const x = from + 0.35 + ((w - 0.7) * i) / groups;
			pier(c, x, UP.first + 0.1, 0.55, UP.eaves - UP.first - 0.5, 0.14, SMOOTH);
		}
		for (const x of w > 4 ? [from + 0.2] : [from + 0.2, to - 0.2])
			downpipe(c, x, UP.first + 0.1, UP.eaves);
		run(c, from, to, UP.second - 0.35, ledge(0.2, 0.4), SMOOTH);
		run(c, from, to, UP.eaves - 0.3, cornice(0.6, 0.6), SMOOTH);
	});
	box(c, [(from + to) / 2, UP.first - 0.1, -BACK / 2], [w, 0.15, BACK], SMOOTH, 'down n');
	c.at(from, 0, 0.02, 0, () => balustrade(c, w, UP.first + 0.05, 0.95, SMOOTH));
	c.at(from + 0.2, 0, 0, 0, () => flowers(c, w - (w > 4 ? 1.7 : 0.4), UP.first + 1.02, 0.02));
	if (w > 4) {
		const [a, b] = [to - 1.25, to + 0.05];
		pierced(c, oblong(a, UP.first, b, 14.7), [], LIME);
		c.along([a, -BACK], [a, 0], 0, (l) => pierced(c, oblong(0, UP.first, l, 14.7), [], LIME));
		shoulder(c, [a, b], [14.7, UP.eaves - 0.3], BACK, [LIME, SMOOTH]);
	}
}

function front(c: Clay, w: number): void {
	for (const house of HOUSES) {
		if (house.kind === 'slim') {
			slim(c, house);
			continue;
		}
		shops(c, house);
		firstFloor(c, house);
		if (house.kind === 'link') link(c, house);
		else if (house.kind === 'end') end(c, house);
		else {
			gableFloors(c, house);
			top(c, house);
			const tip: V3 = [(house.from + house.to) / 2, UP.tip + 0.1, -0.4];
			if (house.kind === 'door') herald(c, tip);
			else ship(c, tip);
		}
	}
	const last = HOUSES.at(-2)!.from;
	for (const [x, wide] of [
		[13.4, 1.5],
		[29, 1.5],
		[44.4, 2.8]
	] as const)
		lucarne(c, [x, UP.eaves + 1, -1.5], wide);
	gable(c, [0, -12.5, last, -BACK + 0.4], UP.eaves + 0.3, 8.6, TILES, {
		gables: LIME,
		hips: [0, 4],
		over: 0.35
	});
	lid(
		c,
		[
			[last, -1],
			[w, -1],
			[w, -14],
			[last, -14]
		],
		16.1,
		dim(LIME, 0.6)
	);
	storeTop(c, w);
}

export const oberpollinger: Famous = {
	patch: {
		name: 'Oberpollinger',
		ring: [
			[-549, -227],
			[-544, -227],
			[-544, -221],
			[-549, -221]
		],
		least: 5000
	},
	model: {
		name: 'Oberpollinger',
		at: [-546.5, -223.7],
		reach: 82,
		near: 100,
		make(c, ground) {
			const y = ground(-583, -168);
			c.flood = { ground: y, reach: 26, level: 0.35 };
			c.at(0, y, 0, 0, () => backWalls(c));
			c.along(...FRONT, y, (w) => front(c, w));
		}
	}
};
