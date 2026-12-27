// The west front of the Residenz on Residenzstrasse, 1611-1619: 128 m of plaster on which all the
// pilasters, niches and gables are only painted in grey, and in it two portals of red marble with
// bronze lions and the Virgin in her niche between them. Metres from north (x 0) to south (x 128),
// z out over the street; the wing lies behind at negative z.
import type { HeightAt } from '../../../city/height';
import type { Clay, V2, V3 } from '../kit/clay';
import type { Opening } from '../kit/openings';
import { dim, PANES, skin } from '../kit/skins';
import type { Famous } from './index';
import { chimney, dormers, eaves, saddle, string } from './kit-fronts';
import { pierced, type Sash, sash } from './kit-panes';
import { bay, frieze, GREY, PLASTER, pier } from './residenz-paint';
import { gateway } from './residenz-passage';
import { portal, shrine } from './residenz-portal';

const FRONT: [V2, V2] = [
	[173.6, -513.2],
	[154.8, -386.6]
];
/** The back of the wing from north to south, in metres of the front's own frame. */
const BACK: V2[] = [
	[3.9, -25.6],
	[35.3, -21.2],
	[65.3, -16.1],
	[79.1, -12.6],
	[82.7, -12.7],
	[90.5, -12.7],
	[101.2, -12.8],
	[120.1, -13.1],
	[130.1, -13.1]
];
const [LONG, EAVES, RISE] = [128, 17.6, 9.2];
const ROOF = skin('tiles', 0x8a5442);
const YARD = skin('plaster', 0xd8d0bd);
const FRAME = skin('plain', 0xe4ded0);
/** The axes: windows stand evenly to both sides of the niche, two of them are portals. */
const [MID, STEP] = [64, 4.35];
const PORTALS = [MID - 4 * STEP, MID + 4 * STEP];
const AXES = Array.from({ length: 29 }, (_, i) => MID + (i - 14) * STEP);
/** The way through the southern portal into the chapel court, as the map has it. */
const WAY = { x: 81.4, wide: 3.4, high: 3.55, deep: 12.5 };

const SASH: Sash = { frame: FRAME, deep: 0.3, across: 4, up: 5, bar: 0.032, transom: 0.64 };
const SMALL: Sash = { ...SASH, up: 2, transom: 0, lived: 0.4 };

/** The rows of windows: their sills, widths and heights. */
export const ROWS = [
	{ y: 1.9, w: 1.6, h: 2.7 },
	{ y: 6.1, w: 1.5, h: 1.25 },
	{ y: 9.5, w: 1.6, h: 3.1 },
	{ y: 14.3, w: 1.5, h: 1.3 }
] as const;

function front(c: Clay): void {
	const holes: Opening[] = [];
	for (const x of AXES) {
		const taken = [MID, ...PORTALS].some((p) => Math.abs(p - x) < 0.1);
		ROWS.forEach(({ y, w, h }, k) => {
			if (taken && k < 2) return;
			if (Math.abs(x - MID) < 0.1 && k < 3) return;
			holes.push({ x, y, w, h, head: 'flat' });
		});
	}
	const gate = { x: WAY.x, y: 0, w: WAY.wide, h: WAY.high, head: 'flat' as const };
	const niche = { x: MID, y: 4, w: 3.6, h: 7, head: 'flat' as const };
	pierced(c, [0, -1.5, LONG, EAVES], c.detail ? [...holes, niche] : holes, PLASTER, [gate]);
	gateway(c, gate, -1.5, WAY.deep);
	for (const o of holes) sash(c, o, PLASTER, o.h < 2 ? SMALL : SASH);
	for (const run of [
		[0, MID - 2.2],
		[MID + 2.2, LONG]
	] as V2[])
		string(c, run, 8.3, 0.3, GREY);
	frieze(c, LONG, [WAY.x - WAY.wide / 2, WAY.x + WAY.wide / 2]);
	eaves(c, [0, LONG], EAVES - 0.7, 0.8, FRAME);
	for (const x of AXES) {
		const over = PORTALS.some((p) => Math.abs(p - x) < 0.1);
		bay(c, x, Math.abs(x - MID) < 0.1 ? 1 : over ? 2 : 4);
	}
	for (let i = 0; i <= AXES.length; i++) {
		const x = MID + (i - 14.5) * STEP;
		pier(
			c,
			x,
			PORTALS.some((p) => Math.abs(p - x) < 2.5)
		);
	}
	for (const x of PORTALS) portal(c, x, Math.abs(x - WAY.x) < 1);
	shrine(c, MID);
}

function yardside(c: Clay): void {
	for (let i = BACK.length - 1; i > 0; i--)
		c.along(BACK[i]!, BACK[i - 1]!, 0, (w) => {
			const [x] = BACK[i]!;
			if (Math.abs(x - 82.7) < 0.1) {
				const o = { x: w / 2, y: 0, w: WAY.wide, h: WAY.high, head: 'flat' as const };
				pierced(c, [0, -1.5, w, EAVES], [], YARD, [o]);
				return;
			}
			const n = c.detail ? Math.floor(w / 5) : 0;
			const holes = Array.from({ length: n }, (_, k) => ((k + 0.5) * w) / n).flatMap((at) =>
				ROWS.map(({ y, w: wide, h }): Opening => ({ x: at, y, w: wide, h, head: 'flat' }))
			);
			pierced(c, [0, -1.5, w, EAVES], holes, YARD);
			for (const o of holes) sash(c, o, YARD, { ...SMALL, across: 2 });
			eaves(c, [0, w], EAVES - 0.6, 0.7, FRAME);
		});
}

/** The ridge runs six and a half metres behind the front; to the courts the roof falls slower. */
function roof(c: Clay): void {
	const outer = BACK.map(([x], i): V2 => [i ? Math.min(x, LONG) : 0, 0]);
	outer[outer.length - 1] = [LONG, 0];
	const at = BACK.map(([, z]) => Math.min(6.6 / -z, 0.5));
	saddle(c, outer, BACK, EAVES, ROOF, { rise: RISE, at, over: 0.85, gables: YARD });
	const xs = AXES.filter((_, i) => i % 2 === 1);
	const size = [1.6, 1.05, 1.1] as const;
	dormers(c, xs, EAVES, RISE / 6.6, size, FRAME, ROOF, PANES);
	for (const x of [9, 27, 43, 58, 74, 88, 104, 120])
		chimney(c, [x, EAVES + RISE - 1.6, -7.6], 1.5, 3, dim(YARD, 0.86));
}

function make(c: Clay, ground: HeightAt): void {
	const y = ground(158, -440);
	c.flood = { ground: y, reach: 26, level: 0.75 };
	c.along(...FRONT, y, () => {
		front(c);
		yardside(c);
		roof(c);
		// The end towards the Hofgarten stands higher than its neighbour.
		const end: V3[] = [
			[3.9, -1.5, -25.6],
			[0, -1.5, 0],
			[0, EAVES, 0],
			[3.9, EAVES, -25.6]
		];
		c.flat(end, YARD);
	});
}

export const residenz: Famous = {
	model: { name: 'Residenz Westfront', at: [170, -449], reach: 68, near: 90, make },
	patch: {
		name: 'Residenz Westfront',
		ring: [
			[172, -452],
			[181, -452],
			[181, -443],
			[172, -443]
		],
		least: 1500
	}
};
