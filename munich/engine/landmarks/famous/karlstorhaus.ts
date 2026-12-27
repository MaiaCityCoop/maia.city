// The gabled house beside the Karlstor: cream stucco, a steep gable towards Neuhauser Strasse with a
// Madonna in golden rays, and at the corner to the gate a slim eight-sided oriel with an onion dome.
// Metres along the gable front from the oriel to the north, z out over the street.
import type { Clay, V2, V3 } from '../kit/clay';
import { type Opening, outline, sheet, surround } from '../kit/openings';
import { lump } from '../kit/ornament';
import { box, cornice, gable, lathe, ledge, moulding } from '../kit/shapes';
import { dim, type Skin, skin } from '../kit/skins';
import type { Famous } from '.';
import { EDGE, hole, madonna, oriel, STUCCO, TIN, TRIM, WINDOW } from './karlstorhaus-oriel';
import { cloth } from './kit-cloth';
import { sash } from './kit-panes';

const FOOT = skin('ashlar', 0xb4a88f);
const TILES = skin('tiles', 0x9a5746);
const SHOP = skin('plain', 0x2f2a26);

const FRONT: [V2, V2] = [
	[-626, -182.29],
	[-621.1, -192.04]
];
/** The front is as wide as the gable, a little wider than the map has it; the tip is over `mid`. */
const [WIDE, MID, EAVES, TIP] = [13.1, 6.55, 15.9, 24.9];
/** The back of the house in the front's frame: the west gable and the wing to the north. */
const [WEST, SHIFT] = [-21.4, -2.02];
const FLOORS = [5.55, 8.95, 12.75] as const;

/** A wall of any outline with its windows, each in a smooth frame of stucco. */
function walled(c: Clay, edge: readonly V2[], holes: readonly Opening[]): void {
	sheet(
		c,
		edge,
		holes.map((o) => outline(o, c.detail)),
		STUCCO
	);
	for (const o of holes) {
		sash(c, o, STUCCO, WINDOW);
		if (c.detail) cloth(c, o, 0.015 - WINDOW.deep, 0.62);
		if (!c.detail) continue;
		surround(c, o, 0.17, 0.045, TRIM, false);
		box(c, [o.x, o.y - 0.13, 0.07], [o.w + 0.4, 0.13, 0.18], EDGE, 'n');
	}
}

/** Shops on the ground floor: dark frames, a door in the second one, a ledge over them. */
function shops(c: Clay, w: number, n: number, [x0, x1]: V2 = [0, w]): void {
	const each = (x1 - x0) / n;
	const holes = Array.from({ length: n }, (_, i) => hole(x0 + (i + 0.5) * each, 0.45, each - 1, 3));
	const edge: V2[] = [
		[0, -1.5],
		[w, -1.5],
		[w, 4.4],
		[0, 4.4]
	];
	sheet(
		c,
		edge,
		holes.map((o) => outline(o, c.detail)),
		FOOT
	);
	const across = Math.max(Math.round((each - 1) / 1.1), 1);
	holes.forEach((o, i) => {
		sash(c, o, FOOT, { frame: SHOP, deep: 0.4, across, up: 1, bar: 0.06, transom: 0.76, lived: 0 });
		if (c.detail && i % 3 === 1) box(c, [o.x, -0.6, -0.1], [1.3, 1.05, 0.5], FOOT);
	});
	moulding(
		c,
		[
			[0, 0],
			[w, 0]
		],
		4.3,
		ledge(0.16, 0.34),
		EDGE,
		false
	);
}

/** The string under the gable, on small consoles. */
function belt(c: Clay, x0: number, x1: number): void {
	moulding(
		c,
		[
			[x0, 0],
			[x1, 0]
		],
		EAVES - 0.35,
		cornice(0.2, 0.35),
		EDGE,
		false
	);
	if (!c.detail) return;
	for (let x = x0 + 1.4; x < x1; x += 2.5)
		lump(c, [x, EAVES - 0.42, 0.08], [0.2, 0.16, 0.1], EDGE, 6);
}

/** The coping along both slopes of a gable that stands from `a` to `b`: tin over stucco. */
function rake(c: Clay, a: number, b: number): void {
	const mid = (a + b) / 2;
	for (const [x, s] of [
		[a, -1],
		[b, 1]
	] as const) {
		const lay = (skin: Skin, ...p: V3[]) => c.flat(s > 0 ? p : p.reverse(), skin);
		const line = (up: number, z: number): [V3, V3] => [
			[x, EAVES + up, z],
			[mid, TIP + up, z]
		];
		const [[p, q], [r, t], [u, v], [m, n]] = [
			line(0, 0.14),
			line(0.3, 0.14),
			line(0.3, -0.5),
			line(0, 0)
		];
		lay(EDGE, p, r, t, q);
		lay(TIN, r, u, v, t);
		if (c.detail) lay(dim(EDGE, 0.6), m, p, q, n);
	}
}

/** The great front: four axes, five rows of windows, the last with two under the tip. */
function front(c: Clay): void {
	const axes = [2.95, 5.4, 7.7, 10.15];
	const rows = [...FLOORS, 16.1].flatMap((y) => axes.map((x) => hole(x, y)));
	const top = [5.4, 7.7].map((x) => hole(x, 19.3, 1.05, 1.45));
	shops(c, WIDE, 3, [1.7, WIDE]);
	walled(
		c,
		[
			[0, 4.4],
			[WIDE, 4.4],
			[WIDE, EAVES],
			[MID, TIP],
			[0, EAVES]
		],
		[...rows, ...top]
	);
	belt(c, 1.3, WIDE);
	rake(c, 0, WIDE);
	// Its right end stands before the neighbour's wall.
	c.along([WIDE, 0], [WIDE, -0.4], 0, (d) =>
		sheet(
			c,
			[
				[0, -1.5],
				[d, -1.5],
				[d, EAVES],
				[0, EAVES]
			],
			[],
			STUCCO
		)
	);
	if (!c.detail) return;
	for (const x of [4.15, MID - 0.5, MID + 0.5, WIDE - 4.15]) {
		const high = TIP - (Math.abs(x - MID) * (TIP - EAVES)) / MID - 0.1;
		box(c, [x, EAVES, 0.025], [0.1, high - EAVES, 0.05], TRIM, 'n up down');
	}
	madonna(c, [MID, 17.5, 0.04]);
	c.at(MID, TIP + 0.25, -0.2, 0, () => {
		box(c, [0, -0.3, 0], [0.5, 0.55, 0.6], TIN);
		lathe(
			c,
			[
				[0.14, 0.2],
				[0.05, 0.5],
				[0.11, 0.66],
				[0.04, 0.8],
				[0, 1.35]
			],
			TIN,
			{ sides: 6 }
		);
	});
}

/** The side towards the gate, and the plain walls at the back. */
function side(c: Clay, a: V2, b: V2, high = EAVES, gabled = false): void {
	c.along(a, b, 0, (w) => {
		const n = Math.max(Math.round(w / 3.1), w > 2.5 ? 1 : 0);
		const xs = Array.from({ length: n }, (_, i) => ((i + 0.5) * w) / n);
		const holes = FLOORS.flatMap((y) => xs.map((x) => hole(x, y)));
		if (gabled) for (const x of [-3.6, -1.2, 1.2, 3.6]) holes.push(hole(w / 2 + x, 16.1));
		if (n) shops(c, w, Math.max(Math.round(w / 4), 1), [0, w - (gabled ? 0 : 1.7)]);
		const edge: V2[] = [
			[0, n ? 4.4 : -1.5],
			[w, n ? 4.4 : -1.5],
			[w, high]
		];
		if (gabled) edge.push([w / 2, TIP]);
		walled(c, [...edge, [0, high]], holes);
		belt(c, 0, w);
		if (gabled) rake(c, 0, w);
	});
}

/** The steep roof behind the gable, and the one over the wing at the back. */
function roofs(c: Clay): void {
	const [z0, z1] = [0.1, WEST - 0.1];
	const ridge: [V3, V3] = [
		[MID, TIP, z0],
		[MID + SHIFT, TIP, z1]
	];
	const eave = (x: number, s: number): [V3, V3] => [
		[x + s * 0.3, EAVES - 0.4, z0],
		[x + SHIFT + s * 0.3, EAVES - 0.4, z1]
	];
	const [l, r] = [eave(0, -1), eave(WIDE, 1)];
	c.flat([l[1], l[0], ridge[0], ridge[1]], TILES);
	c.flat([r[0], r[1], ridge[1], ridge[0]], TILES);
	c.along([6.2, -14.9], [24, -12.9], 0, (w) => {
		gable(c, [0, -5.9, w, 5.9], EAVES, 7.8, TILES, { over: 0.3, gables: STUCCO });
		if (c.detail) for (const x of [9, 14.5]) stack(c, [x, 21.4, 1.6]);
	});
	if (!c.detail) return;
	stack(c, [MID - 0.9, 22.6, -8.5]);
	stack(c, [MID - 1.6, 22, -16]);
	const pitch = (TIP - EAVES) / MID;
	for (const z of [-5.5, -10, -14.5]) {
		const [x, y] = [1.5 + (SHIFT * z) / WEST, EAVES + 1.5 * pitch];
		c.at(x, y, z, Math.PI / 2, () => {
			box(c, [0, -0.2, -0.95], [1.1, 1.35, 1.9], STUCCO, 'n up down');
			box(c, [0, 1.15, -0.9], [1.45, 0.12, 2.3], TIN, 'n');
			sash(c, hole(0, 0.05, 0.75, 0.95), STUCCO, { ...WINDOW, deep: -0.02, up: 1 });
		});
	}
}
function stack(c: Clay, [x, y, z]: V3): void {
	box(c, [x, y, z], [0.7, 3.4, 1], STUCCO);
	box(c, [x, y + 3.4, z], [0.9, 0.12, 1.2], EDGE, 'none');
}

function make(c: Clay, ground: (x: number, z: number) => number): void {
	const y = ground(-622, -184);
	c.flood = { ground: y, reach: 25, level: 0.4 };
	c.along(...FRONT, y, () => {
		c.at(0, 0, 0.25, 0, () => front(c));
		oriel(c);
		side(c, [SHIFT, WEST], [0, 0.1]);
		side(c, [WIDE + SHIFT, WEST], [SHIFT, WEST], EAVES, true);
		side(c, [24.5, -18.3], [11, -20.6]);
		roofs(c);
	});
}

export const karlstorhaus: Famous = {
	model: { name: 'Haus am Karlstor', at: [-633.5, -197.5], reach: 17, near: 90, make },
	patch: {
		name: 'Haus am Karlstor',
		ring: [
			[-637, -200],
			[-630, -200],
			[-630, -194],
			[-637, -194]
		],
		least: 300
	}
};
