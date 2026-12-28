// The Friedensengel, 1899: an open hall of pillars and stone women on the upper terrace, a fluted
// column on it that carries the golden angel, and below it the wall with two double flights of
// stairs, the grotto between them and the fountain on the lower terrace. 38 metres in all.
import type { Clay, V2, V3 } from '../../../landmarks/kit/clay';
import { balustrade, figure, limb } from '../../../landmarks/kit/ornament';
import { wall } from '../../../landmarks/kit/openings';
import {
	box,
	cap,
	cornice,
	lathe,
	moulding,
	prism,
	rectangle
} from '../../../landmarks/kit/shapes';
import { DARK, dim, GOLD, type Skin, skin } from '../../../landmarks/kit/skins';
import type { Model } from '../../../landmarks/models/model';
import { ANGEL } from '../plan';
import { angel } from './figure';

const STONE = skin('ashlar', 0xcfc4ab);
const SMOOTH = skin('plain', 0xcdc2a8);
const FLOOR = skin('ashlar', 0xb5ac98);
const RUSTIC = skin('rustic', 0xb9ad93);
const MOSAIC = skin('fresco', 0xd8a640);
/** Metres from the upper terrace down to the lower one, and to the landing between the flights. */
export const DROP = ANGEL.upper - ANGEL.lower;
const HALF = DROP / 2;
/** Heights over the upper terrace: floor of the hall, top of the hall, foot of the angel. */
export const HIGH = { floor: 1.1, hall: 8.6, column: 9.9, angel: 31.4 } as const;
/** Where the stairs lie: from the middle outwards, and from the hall towards the river. */
const FLIGHT = { from: 7.5, to: 17, end: 20.6 } as const;
const BACK = 13.2;
const MID = 16.9;
const FRONT = 20.4;

/** Steps from (x0, y0) up to (x1, y1) between two depths, as treads and risers on a solid body. */
function steps(c: Clay, [x0, y0]: V2, [x1, y1]: V2, [z0, z1]: V2, foot: number): void {
	const n = c.detail ? Math.round((y1 - y0) / 0.155) : 5;
	const way = Math.sign(x1 - x0);
	for (let i = 0; i < n; i++) {
		const [a, b] = [x0 + ((x1 - x0) * i) / n, x0 + ((x1 - x0) * (i + 1)) / n];
		const y = y0 + ((y1 - y0) * (i + 1)) / n;
		const [w, e] = way > 0 ? [a, b] : [b, a];
		const tone = dim(FLOOR, 1 - (i % 3) * 0.03);
		c.flat(
			[
				[w, y, z1],
				[e, y, z1],
				[e, y, z0],
				[w, y, z0]
			],
			tone
		);
		const low = y - (y1 - y0) / n;
		const riser: V3[] = [
			[a, low, z0],
			[a, low, z1],
			[a, y, z1],
			[a, y, z0]
		];
		c.flat(way > 0 ? riser : riser.reverse(), dim(SMOOTH, 0.72));
		c.flat(
			[
				[w, foot, z1],
				[e, foot, z1],
				[e, y, z1],
				[w, y, z1]
			],
			RUSTIC
		);
	}
}

/** A stone rail that climbs with the stairs along x, its foot on them. */
function rail(c: Clay, [x0, y0]: V2, [x1, y1]: V2, z: number): void {
	const [a, b]: [V2, V2] =
		x0 < x1
			? [
					[x0, y0],
					[x1, y1]
				]
			: [
					[x1, y1],
					[x0, y0]
				];
	const strip = (low: number, high: number, wide: number, s: Skin) => {
		const p = (q: V2, up: number, d: number): V3 => [q[0], q[1] + up, z + d];
		c.flat([p(a, low, wide), p(b, low, wide), p(b, high, wide), p(a, high, wide)], s);
		c.flat([p(b, low, -wide), p(a, low, -wide), p(a, high, -wide), p(b, high, -wide)], s);
		c.flat([p(a, high, wide), p(b, high, wide), p(b, high, -wide), p(a, high, -wide)], s);
		c.flat([p(b, low, wide), p(a, low, wide), p(a, low, -wide), p(b, low, -wide)], s);
	};
	strip(-0.1, 0.24, 0.17, SMOOTH);
	strip(0.84, 1, 0.2, SMOOTH);
	const n = Math.round((b![0] - a![0]) / (c.detail ? 0.34 : 2.4));
	for (let i = 0; i <= n; i++) {
		const t = i / n;
		const [x, y] = [a![0] + (b![0] - a![0]) * t, a![1] + (b![1] - a![1]) * t];
		const post = i % 8 === 0 || i === n;
		if (c.detail && !post)
			c.at(x, y + 0.2, z, 0, () =>
				lathe(
					c,
					[
						[0.07, 0],
						[0.11, 0.18],
						[0.05, 0.42],
						[0.085, 0.66]
					],
					SMOOTH,
					{ sides: 6 }
				)
			);
		else box(c, [x, y - 0.1, z], [0.4, 1.16, 0.44], SMOOTH);
	}
}

/** One side's two flights with the landing they turn on. */
function flights(c: Clay, side: number): void {
	const x = (v: number) => v * side;
	steps(c, [x(FLIGHT.from), -DROP], [x(FLIGHT.to), -HALF], [MID, FRONT], -DROP - 0.6);
	steps(c, [x(FLIGHT.to), -HALF], [x(FLIGHT.from), 0], [BACK, MID], -DROP - 0.6);
	const [mid, wide] = [x((FLIGHT.to + FLIGHT.end) / 2), FLIGHT.end - FLIGHT.to];
	box(
		c,
		[mid, -DROP - 0.6, (BACK + FRONT) / 2],
		[wide, HALF + 0.6, FRONT - BACK],
		RUSTIC,
		'down',
		FLOOR
	);
	rail(c, [x(FLIGHT.from), -DROP], [x(FLIGHT.to), -HALF], FRONT - 0.2);
	rail(c, [x(FLIGHT.to), -HALF], [x(FLIGHT.from), 0], MID - 0.1);
	const landing = Math.min(x(FLIGHT.to), x(FLIGHT.end));
	c.at(landing, -HALF, FRONT - 0.02, 0, () => balustrade(c, wide, 0, 1, SMOOTH));
	const end = side > 0 ? { turn: -Math.PI / 2, z: FRONT } : { turn: Math.PI / 2, z: BACK };
	c.at(x(FLIGHT.end), -HALF, end.z, end.turn, () => balustrade(c, FRONT - BACK, 0, 1, SMOOTH));
	// The terrace's own wall behind the landing, and the rail on top of it.
	c.at(Math.min(x(FLIGHT.to), x(FLIGHT.end + 1.2)), 0, BACK, 0, () => {
		wall(c, [0, -DROP - 0.6, wide + 1.2, 0], [], STONE);
		balustrade(c, wide + 1.2, 0, 1, SMOOTH);
	});
}

/** The middle of the wall: a balcony over three niches, water running from the lion in the largest. */
function grotto(c: Clay): void {
	const w = FLIGHT.from;
	c.at(-w, 0, MID, 0, () => {
		const niche = (x: number, wide: number, h: number) => ({
			x: w + x,
			y: -DROP + 0.7,
			w: wide,
			h,
			head: 'round' as const
		});
		wall(
			c,
			[0, -DROP - 0.6, w * 2, -0.5],
			[niche(-4.8, 1.7, 3), niche(0, 3.4, 3.9), niche(4.8, 1.7, 3)],
			RUSTIC,
			{
				deep: 1,
				glass: dim(STONE, 0.5)
			}
		);
		c.at(0, 0, 0.02, 0, () => balustrade(c, w * 2, 0, 1, SMOOTH));
		box(c, [w, -DROP - 0.4, 1.3], [5.4, 1, 2.6], SMOOTH, 'down', DARK);
		for (const x of [-4.8, 4.8]) figure(c, [w + x, -DROP + 0.7, -0.45], 2.2, SMOOTH);
	});
	moulding(
		c,
		[
			[-w, BACK],
			[-w, MID],
			[w, MID],
			[w, BACK]
		],
		-0.5,
		cornice(0.3, 0.5),
		SMOOTH,
		false
	);
	c.flat(
		[
			[-w, 0, MID],
			[w, 0, MID],
			[w, 0, BACK - 1],
			[-w, 0, BACK - 1]
		],
		FLOOR
	);
}

/** The hall: four pillars at the corners, two women between each two, gold within. */
function hall(c: Clay): void {
	const { floor, hall: top } = HIGH;
	const ring = rectangle(9.4, 9.4);
	for (let i = 0; i < 4; i++)
		prism(
			c,
			rectangle(12.4 - i * 0.8, 12.4 - i * 0.8),
			i ? (floor * i) / 4 : -1.6,
			(floor * (i + 1)) / 4,
			i % 2 ? SMOOTH : FLOOR,
			{ top: FLOOR }
		);
	const beam = top - 2.3;
	for (const [x, z] of [
		[-1, -1],
		[1, -1],
		[1, 1],
		[-1, 1]
	] as const) {
		prism(c, rectangle(1.7, 1.7, x * 3.75, z * 3.75), floor, beam, STONE);
		moulding(
			c,
			rectangle(1.7, 1.7, x * 3.75, z * 3.75),
			floor,
			[
				[0.16, 0],
				[0.16, 0.4],
				[0, 0.6]
			],
			SMOOTH
		);
		moulding(c, rectangle(1.7, 1.7, x * 3.75, z * 3.75), beam - 0.45, cornice(0.18, 0.45), SMOOTH);
	}
	for (let k = 0; k < 4; k++)
		c.at(0, floor, 0, (k * Math.PI) / 2, () => {
			for (const x of [-1.15, 1.15]) {
				box(c, [x, 0, 4], [0.95, 0.8, 0.95], SMOOTH);
				figure(c, [x, 0.8, 4], beam - floor - 1.15, SMOOTH);
				box(c, [x, beam - floor - 0.4, 4], [0.9, 0.4, 0.9], SMOOTH, 'up');
			}
			// Mosaics on a ground of gold: war and peace, victory and what culture brings.
			box(c, [0, 0, 1.55], [3.1, beam - floor, 0.02], MOSAIC, 'down up n');
			box(c, [0, 0, 1.6], [3.4, 0.7, 0.12], SMOOTH, 'n');
		});
	const about = rectangle(9.4, 9.4);
	cap(c, about, beam, dim(SMOOTH, 0.8), true);
	moulding(
		c,
		ring,
		beam,
		[
			[0, 0],
			[0, 0.55],
			[0.12, 0.6],
			[0.02, 0.7],
			[0.02, 1.25],
			...cornice(0.6, 0.65).map(([o, h]): V2 => [o, h + 1.25])
		],
		SMOOTH
	);
	if (c.detail)
		for (let k = 0; k < 4; k++)
			c.at(0, 0, 0, (k * Math.PI) / 2, () => {
				for (let i = 0; i < 9; i++)
					box(c, [(i - 4) * 1.02, beam + 0.76, 4.72], [0.5, 0.42, 0.06], dim(GOLD, 0.7), 'n');
			});
	prism(c, rectangle(8.8, 8.8), beam + 1.9, top, STONE, { top: FLOOR });
	prism(c, rectangle(4.6, 4.6), top, HIGH.column, SMOOTH, { top: FLOOR });
}

/** The column with its flutes, two rows of leaves under a slab, and the ball the angel stands on. */
function column(c: Clay): void {
	const y = HIGH.column;
	const [r, head] = [1.28, HIGH.angel - 3.4];
	lathe(
		c,
		[
			[2, y],
			[2, y + 0.4],
			[1.75, y + 0.6],
			[1.85, y + 0.85],
			[1.45, y + 1.1],
			[r, y + 1.35]
		],
		SMOOTH,
		{ sides: c.detail ? 28 : 10 }
	);
	const [flutes, rows] = [22, 6];
	const thick = (t: number) => r * (1 - 0.17 * t ** 1.5);
	const parts = c.detail ? flutes * 2 : 10;
	for (let i = 0; i < rows; i++)
		for (let k = 0; k < parts; k++) {
			const at = (j: number, t: number): V3 => {
				const a = (j / parts) * Math.PI * 2;
				const q = thick(t) * (c.detail && j % 2 ? 0.945 : 1);
				return [Math.cos(a) * q, y + 1.35 + (head - y - 1.35) * t, Math.sin(a) * q];
			};
			const [t0, t1] = [i / rows, (i + 1) / rows];
			const dark = (j: number) => (c.detail && j % 2 ? 0.7 : 1);
			c.flat([at(k + 1, t0), at(k, t0), at(k, t1), at(k + 1, t1)], SMOOTH, {
				shade: [dark(k + 1), dark(k), dark(k), dark(k + 1)]
			});
		}
	const [top, neck] = [head + 2.2, thick(1)];
	lathe(
		c,
		[
			[neck, head],
			[neck * 1.12, head + 0.1],
			[neck, head + 0.2],
			[neck * 1.08, head + 1.2],
			[neck * 1.45, top]
		],
		dim(SMOOTH, 0.8),
		{ sides: 14 }
	);
	if (c.detail)
		for (const [n, low, high, out] of [
			[10, 0.2, 1.1, 0.3],
			[10, 0.6, 1.75, 0.45]
		] as const)
			for (let i = 0; i < n; i++) {
				const a = ((i + (low > 0.3 ? 0.5 : 0)) / n) * Math.PI * 2;
				c.at(Math.cos(a) * neck, head, Math.sin(a) * neck, a - Math.PI / 2, () => {
					limb(c, [0, low, 0.02], [0, high - 0.12, 0.16], 0.2, SMOOTH, 0.85, 5);
					limb(c, [0, high - 0.12, 0.16], [0, high - 0.16, out], 0.16, SMOOTH, 0.6, 5);
				});
			}
	box(c, [0, top, 0], [neck * 3.2, 0.42, neck * 3.2], SMOOTH, 'none');
	lathe(
		c,
		[
			[1, top + 0.42],
			[0.9, top + 0.6],
			[0.55, HIGH.angel - 0.45],
			[0.7, HIGH.angel - 0.2],
			[0.5, HIGH.angel]
		],
		GOLD,
		{ sides: 12 }
	);
}

/** The basin on the lower terrace: a broad ring of stone, the water in it and a bowl in the middle. */
function basin(c: Clay): void {
	const foot = -DROP;
	const sides = c.detail ? 48 : 16;
	lathe(
		c,
		[
			[8.3, foot - 0.5],
			[8.3, foot + 0.34],
			[8.42, foot + 0.4],
			[8.42, foot + 0.52],
			[7.75, foot + 0.52],
			[7.75, foot + 0.05]
		],
		SMOOTH,
		{ sides }
	);
	lathe(
		c,
		[
			[1.6, foot],
			[1.3, foot + 0.5],
			[0.5, foot + 0.9],
			[0.45, foot + 1.5],
			[1.7, foot + 1.95],
			[1.75, foot + 2.05],
			[0, foot + 1.98]
		],
		SMOOTH,
		{ sides: c.detail ? 20 : 8 }
	);
}
export const BASIN = { out: 45.6, r: 7.78, level: 0.3 } as const;

/** A part of it, told from the middle of the terrace. */
const part = (mould: (c: Clay) => void) => (c: Clay) => {
	c.flood = { ground: ANGEL.upper, reach: 60, level: 0.9 };
	c.at(ANGEL.at[0], ANGEL.upper, ANGEL.at[1], ANGEL.turn, () => mould(c));
};
const PARTS = [
	...[part(hall), part(column)],
	part((c) => c.at(0, HIGH.angel, 0, 0, () => angel(c), 1.16)),
	part(grotto),
	...[-1, 1].map((side) => part((c) => flights(c, side))),
	part((c) => c.at(0, 0, BASIN.out, 0, () => basin(c)))
];

export const friedensengel: Model = {
	name: 'Friedensengel',
	at: ANGEL.at as V2,
	reach: 24,
	parts: PARTS,
	make(c) {
		for (const mould of PARTS) mould(c);
	}
};
