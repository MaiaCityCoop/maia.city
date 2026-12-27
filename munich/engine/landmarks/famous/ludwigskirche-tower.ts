// One of the two towers of the Ludwigskirche: a closed white shaft with cut corners that opens
// only near its top, in one twin window and one round one to a side, and over the second of its
// two galleries a broad blunt spire of darker stone. Heights read off a photograph from the south.
import type { Clay, V2, V3 } from '../kit/clay';
import { jamb, sheet } from '../kit/openings';
import { finial, limb } from '../kit/ornament';
import { cap, ledge, moulding, rectangle } from '../kit/shapes';
import { DARK, dim, skin } from '../kit/skins';
import { PLINTH } from './ludwigskirche-front';
import { bow, consoles, lisene, pierced, plane } from './kit-ludwig';

const STONE = skin('plaster', 0xddd6c6);
const FOOT = skin('ashlar', 0xe2dbcc);
const TRIM = skin('plain', 0xe0dacb);
const FRIEZE = skin('carved', 0xd9d1c0);
const SPIRE = skin('plaster', 0xb9ad99);
const RIB = skin('plain', 0xd3cab8);
const TIP = skin('copper', 0x4c5a52);
/** The square foot, the shaft over the roofs and the storey of the bells: width and cut corner. */
const FEET = 7.1;
const [LOW, LOWCUT] = [7.1, 1.25];
const [HIGH, HIGHCUT] = [6, 0.72];
const [ROOF, BELT, CROWN, FOOTING, TOP] = [27.5, 40.7, 55.4, 57.6, 69.2];

/** A square with cut corners: its even sides are the broad ones. */
function cut(size: number, by: number, out = 0): V2[] {
	const [h, k] = [size / 2 + out, size / 2 - by + out * 0.41];
	return [
		[-k, h],
		[k, h],
		[h, k],
		[h, -k],
		[k, -h],
		[-k, -h],
		[-h, -k],
		[-h, k]
	];
}

const round = (x: number, y: number, r: number, n: number, turn = 0): V2[] =>
	Array.from({ length: n }, (_, i): V2 => {
		const a = turn + (i / n) * Math.PI * 2;
		return [x + Math.cos(a) * r, y + Math.sin(a) * r];
	});

/** Four round leaves around a middle. */
function leaf(x: number, y: number, r: number, n: number): V2[] {
	return Array.from({ length: 4 }, (_, k) =>
		Array.from({ length: n }, (_, i): V2 => {
			const [turn, a] = [(k * Math.PI) / 2, -2 + (i / (n - 1)) * 4];
			const [u, v] = [r * 0.55 + Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45];
			return [
				x + Math.cos(turn) * u - Math.sin(turn) * v,
				y + Math.sin(turn) * u + Math.cos(turn) * v
			];
		})
	).flat();
}

/** A wall of any holes with the dark behind them, `deep` metres in. */
function open(c: Clay, edge: V2[], holes: V2[][], deep: number, z = 0): void {
	sheet(c, edge, holes, STONE, z);
	const back = c.detail ? z - deep : z;
	for (const ring of holes) {
		if (c.detail) jamb(c, ring, z, back, STONE);
		sheet(c, ring, [], DARK, back);
	}
}

const rect = (x0: number, y0: number, x1: number, y1: number): V2[] => [
	[x0, y0],
	[x1, y0],
	[x1, y1],
	[x0, y1]
];

/** The strips at both sides of a broad face and over it: the field between them lies back. */
function field(c: Clay, w: number, y0: number, y1: number, side: number, head: number): void {
	const inside = rect(side, y0, w - side, y1 - head);
	const [a, b, d, e] = inside as [V2, V2, V2, V2];
	c.flat(
		[
			[0, y0, 0],
			[a[0], y0, 0],
			[e[0], e[1], 0],
			[0, y1, 0]
		] as V3[],
		TRIM
	);
	c.flat(
		[
			[b[0], y0, 0],
			[w, y0, 0],
			[w, y1, 0],
			[d[0], d[1], 0]
		] as V3[],
		TRIM
	);
	c.flat(
		[
			[e[0], e[1], 0],
			[d[0], d[1], 0],
			[w, y1, 0],
			[0, y1, 0]
		] as V3[],
		TRIM
	);
	jamb(c, inside, 0, -0.16, TRIM);
}

/** The twin window under its one arch. */
function bells(c: Clay, x: number): void {
	const [y, w, h] = [46.2, 2.15, 4.4];
	const n = c.detail ? 12 : 6;
	const over = bow({ x, y, w, h }, 14);
	const pair = [-1, 1].map((s) =>
		bow({ x: x + s * w * 0.245, y: y + 0.12, w: w * 0.38, h: h * 0.8 }, n)
	);
	c.at(0, 0, -0.42, 0, () => open(c, over, [...pair, round(x, y + 3.82, 0.26, 8)], 0.7));
	jamb(c, over, -0.16, -0.42, STONE);
	const rim = bow({ x, y, w, h }, 14, 0.24);
	sheet(c, rim.slice(0), [over], TRIM, -0.1);
	c.flat(
		[
			[x - 1.35, 45.95, 0.1],
			[x + 1.35, 45.95, 0.1],
			[x + 1.35, 46.2, 0],
			[x - 1.35, 46.2, 0]
		],
		TRIM
	);
	c.flat(
		[
			[x - 1.35, 45.8, -0.16],
			[x + 1.35, 45.8, -0.16],
			[x + 1.35, 45.95, 0.1],
			[x - 1.35, 45.95, 0.1]
		],
		dim(TRIM, 0.5)
	);
}

/** One broad side over the roofs: the four-leaf opening, the twin window, the round one. */
function broad(c: Clay, w: number, high: number): void {
	const [x, y1] = [high / 2, CROWN];
	const four = c.detail ? leaf(w / 2, 37, 0.58, 6) : round(w / 2, 37, 0.5, 8);
	const eye = round(x, 53.1, 0.55, c.detail ? 16 : 8);
	if (!c.detail) {
		open(c, rect(0, ROOF, w, BELT), [four], 0);
		const pair = [-1, 1].map((s) => bow({ x: x + s * 0.55, y: 46.2, w: 0.84, h: 3.9 }, 5));
		c.at((w - high) / 2, 0, (HIGH - LOW) / 2, 0, () =>
			open(c, rect(0, BELT, high, y1), [...pair, eye], 0)
		);
		return;
	}
	field(c, w, ROOF, BELT, 0.72, 1.7);
	c.at(0, 0, -0.16, 0, () => open(c, rect(0.72, ROOF, w - 0.72, BELT - 1.7), [four], 0.6));
	moulding(
		c,
		[
			[0.4, 0],
			[w - 0.4, 0]
		],
		BELT - 1.1,
		ledge(0.12, 0.22),
		TRIM,
		false
	);
	c.at((w - high) / 2, 0, (HIGH - LOW) / 2, 0, () => {
		field(c, high, BELT, y1, 0.58, 0.4);
		const hole = bow({ x, y: 46.2, w: 2.15, h: 4.4 }, 14);
		sheet(c, rect(0.58, BELT, high - 0.58, y1 - 0.4), [hole, eye], STONE, -0.16);
		jamb(c, eye, -0.16, -0.7, STONE);
		sheet(c, eye, [], DARK, -0.7);
		bells(c, x);
		// The ring of the round window is pierced by a wreath of small holes.
		sheet(c, round(x, 53.1, 1.02, 20), [round(x, 53.1, 0.62, 16)], TRIM, -0.08);
		for (const [u, v] of round(x, 53.1, 0.82, 12))
			c.flat(
				round(u, v, 0.075, 5).map(([a, b]): V3 => [a, b, -0.06]),
				dim(DARK, 3)
			);
	});
}

/** A gallery on brackets around a storey: its foot at y0, the rail at y1. */
function gallery(c: Clay, size: number, by: number, y0: number, y1: number, crown: boolean): void {
	const out = 0.6;
	const [inner, outer] = [cut(size, by), cut(size, by, out)];
	const floor = y0 + (crown ? 1.15 : 0.55);
	if (!c.detail) {
		moulding(
			c,
			inner,
			y0,
			[
				[0, 0],
				[out, floor - y0],
				[out, y1 - y0]
			],
			TRIM
		);
		cap(c, outer, y1, TRIM);
		return;
	}
	const shade = dim(TRIM, 0.42);
	moulding(
		c,
		inner,
		y0,
		[
			[0.02, 0],
			[0.05, floor - y0]
		],
		shade
	);
	inner.forEach((a, i) =>
		c.along(a, inner[(i + 1) % 8]!, 0, (w) => {
			if (crown) consoles(c, [0, w], y0, [0.2, floor - y0, out - 0.08], 0.4, TRIM);
		})
	);
	moulding(
		c,
		inner,
		floor - 0.02,
		[
			[0, 0],
			[out + 0.1, 0.02],
			[out + 0.1, 0.2],
			[out, 0.26]
		],
		TRIM
	);
	outer.forEach((a, i) =>
		c.along(a, outer[(i + 1) % 8]!, 0, (w) => {
			const [low, top] = [floor + 0.26, y1 - 0.16];
			const n = Math.max(Math.round(w / 0.46), 1);
			if (!crown) return sheet(c, rect(0, low, w, top), [], FRIEZE);
			const mid = (low + top) / 2;
			const holes = Array.from({ length: n }, (_, k) => round(((k + 0.5) * w) / n, mid, 0.13, 6));
			sheet(c, rect(0, low, w, top), holes, TRIM);
			for (const h of holes) sheet(c, h, [], dim(TRIM, 0.16), -0.1);
		})
	);
	moulding(
		c,
		outer,
		y1 - 0.18,
		[
			[0, 0],
			[0.1, 0.04],
			[0.1, 0.18],
			[-0.3, 0.18]
		],
		TRIM
	);
}

/** The spire: broad sides with a row of round ornaments, each smaller than the one below. */
function spire(c: Clay): void {
	const [foot, blunt] = [cut(5.9, 1), 0.1];
	const lift = (p: V2, k: number): V3 => {
		const by = 1 + (blunt - 1) * k;
		return [p[0] * by, FOOTING + (TOP - FOOTING) * k, p[1] * by];
	};
	foot.forEach((p, i) => {
		const q = foot[(i + 1) % 8]!;
		// From far away the pale ribs and the narrow side between two of them are one.
		c.flat([lift(p, 0), lift(q, 0), lift(q, 1), lift(p, 1)], i % 2 && !c.detail ? RIB : SPIRE);
		if (c.detail) limb(c, lift(p, 0), lift(p, 1), 0.17, RIB, 0.6, 6);
	});
	const rows = [
		[2.3, 0.92],
		[4.15, 0.72],
		[5.65, 0.6],
		[6.95, 0.48],
		[8, 0.38]
	] as const;
	const dark = dim(SPIRE, 0.72);
	for (let i = 0; i < 8; i += 2) {
		const [a, b] = [foot[i]!, foot[i + 1]!];
		const on = (p: V2): V3 => [p[0], FOOTING, p[1]];
		plane(c, on(a), on(b), lift([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 1), (w) => {
			for (const [y, r] of c.detail ? rows : rows.slice(0, 3)) {
				const n = c.detail ? 16 : 6;
				if (!c.detail) {
					c.flat(
						round(w / 2, y, r * 0.8, n).map(([u, v]): V3 => [u, v, 0.12]),
						dark
					);
					continue;
				}
				sheet(c, round(w / 2, y, r, n), [round(w / 2, y, r * 0.78, n)], RIB, 0.07);
				sheet(c, round(w / 2, y, r * 0.78, n), [round(w / 2, y, r * 0.2, 6)], dark, 0.02);
				for (const [u, v] of round(w / 2, y, r * 0.5, 6))
					sheet(c, round(u, v, r * 0.17, 6), [], RIB, 0.06);
			}
		});
	}
	limb(c, [0, TOP - 0.2, 0], [0, TOP + 0.5, 0], 0.3, RIB, 0.5, 6);
	finial(c, [0, TOP + 0.45, 0], 0.2, 1, TIP);
}

/** The square foot up to the roofs of the nave: three storeys with next to no window. */
function foot(c: Clay, w: number): void {
	const wall = (y0: number, y1: number, holes: { y: number; w: number; h: number }[]) =>
		pierced(
			c,
			[0, y0, w, y1],
			holes.map((o) => ({ ...o, x: w / 2 })),
			y0 < 0 ? FOOT : STONE,
			{
				...{ glass: DARK, deep: 0.7, n: 8, rings: [{ wide: 0.24, proud: 0.1, skin: TRIM }] }
			}
		);
	if (!c.detail) {
		wall(-1.5, 11, []);
		wall(11, ROOF, [{ y: 18.6, w: 0.8, h: 2.6 }]);
		return;
	}
	const line: V2[] = [
		[0, 0],
		[w, 0]
	];
	wall(-1.5, 11, [{ y: 4.6, w: 0.8, h: 2.6 }]);
	wall(11, ROOF, [{ y: 18.6, w: 0.8, h: 2.6 }]);
	moulding(c, line, 0, PLINTH, TRIM, false);
	moulding(c, line, 11, ledge(0.3, 0.5), TRIM, false);
	moulding(c, line, 14.7, ledge(0.35, 0.6), TRIM, false);
	for (const x of [0.5, w - 0.5]) lisene(c, x, [0, ROOF - 0.5], [1, 0.2], TRIM);
	moulding(c, line, ROOF - 0.5, ledge(0.35, 0.6), TRIM, false);
}

export function tower(c: Clay): void {
	const base = rectangle(FEET, FEET);
	base.forEach((a, i) => c.along(a, base[(i + 1) % 4]!, 0, (w) => foot(c, w)));
	const [low, high] = [cut(LOW, LOWCUT), cut(HIGH, HIGHCUT)];
	cap(c, base, ROOF, TRIM);
	const wide = high[1]![0] - high[0]![0];
	low.forEach((a, i) =>
		c.along(a, low[(i + 1) % 8]!, 0, (w) =>
			i % 2 ? sheet(c, rect(0, ROOF, w, BELT), [], STONE) : broad(c, w, wide)
		)
	);
	high.forEach((a, i) =>
		c.along(a, high[(i + 1) % 8]!, 0, (w) => {
			if (i % 2) sheet(c, rect(0, BELT, w, CROWN), [], STONE);
		})
	);
	gallery(c, LOW, LOWCUT, BELT, 42.4, false);
	if (c.detail) cap(c, cut(LOW, LOWCUT, 0.55), 42.1, TRIM);
	gallery(c, HIGH, HIGHCUT, CROWN, 58.2, true);
	if (c.detail) cap(c, cut(HIGH, HIGHCUT, 0.55), FOOTING - 0.5, TRIM);
	spire(c);
}
