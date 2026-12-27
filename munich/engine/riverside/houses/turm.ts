// The Chinesischer Turm: 25 metres of dark wood in five storeys, each smaller than the one below,
// each with a shingle roof whose corners turn up and carry a gilded bell. Widths of the roofs are
// the map's; the number of corners and the heights of the storeys are by eye.
import type { Clay, V2, V3 } from '../../landmarks/kit/clay';
import { limb } from '../../landmarks/kit/ornament';
import { box, cap, lathe, moulding } from '../../landmarks/kit/shapes';
import { dim, GOLD, skin } from '../../landmarks/kit/skins';
import type { Model } from '../../landmarks/models/model';
import { round } from './kit';

const WOOD = skin('planks', 0x93704d);
const DARKER = skin('planks', 0x6a523b);
/** Larch shingles, silver where the weather comes from. */
const SHINGLE = skin('planks', 0x857a6c);
const STONE = skin('plain', 0xa39c8c);
export const SIDES = 12;

type Tier = {
	/** Floor, eaves, and how much the roof rises. */
	floor: number;
	eaves: number;
	rise: number;
	/** Half the width of the roof, of the ring of posts, and where the roof meets the next storey. */
	roof: number;
	posts: number;
	neck: number;
};
export const TIERS: readonly Tier[] = [
	{ floor: 0.35, eaves: 4.7, rise: 2.3, roof: 9.35, posts: 7.2, neck: 5.9 },
	{ floor: 7, eaves: 9.9, rise: 2, roof: 7.55, posts: 5.5, neck: 4.3 },
	{ floor: 11.9, eaves: 14.5, rise: 1.7, roof: 5.75, posts: 3.95, neck: 2.9 },
	{ floor: 16.2, eaves: 18.5, rise: 1.4, roof: 3.9, posts: 2.6, neck: 1.7 },
	{ floor: 19.9, eaves: 21.7, rise: 1.9, roof: 2.25, posts: 1.45, neck: 0.25 }
];

type Point = (side: number, across: number, t: number) => V3;
/** One side of a roof laid with shingles: every course lies over the next lower one. */
function courses(c: Clay, point: Point, k: number, { roof: r, neck }: Tier): void {
	const n = Math.max(Math.round((r - neck) / 0.24), 4);
	const wide = 6;
	const lip = 0.035;
	const up = ([x, y, z]: V3, by: number): V3 => [x, y + by, z];
	for (let i = 0; i < n; i++) {
		const [t0, t1] = [i / n, (i + 1) / n];
		// Neighbouring courses never have their joints in one line, nor quite the same grey.
		const [shift, tone] = [((i * 7 + k * 3) % 11) * 0.27, 0.86 + ((i * 5 + k * 2) % 7) * 0.045];
		for (let j = 0; j < wide; j++) {
			const [u0, u1] = [j / wide, (j + 1) / wide];
			const ring = [point(k, u0, t1), point(k, u0, t0), point(k, u1, t0), point(k, u1, t1)];
			const raised = [up(ring[0]!, lip), ring[1]!, ring[2]!, up(ring[3]!, lip)];
			const side = (q: V3) =>
				(Math.hypot(q[0], q[2]) * (q === raised[0] || q === raised[1] ? u0 : u1)) / 1.9;
			const uv = raised.map((q, m): V2 => [side(q) + shift, (m === 0 || m === 3 ? t1 : t0) * 2]);
			c.flat(raised, dim(SHINGLE, tone), { uv, shade: [1, 0.72, 0.72, 1] });
			c.flat([ring[3]!, ring[0]!, raised[0]!, raised[3]!], dim(SHINGLE, 0.35));
		}
	}
}

/** A roof of flat sides whose slope hollows out towards the eaves and whose corners sweep up. */
function roof(c: Clay, tier: Tier): void {
	const { eaves, rise, roof: r, neck } = tier;
	const lift = 0.16 * r ** 0.75;
	const [down, wide] = c.detail ? [6, 6] : [2, 2];
	const point: Point = (side, across, t) => {
		const a0 = ((side - 0.5) / SIDES) * Math.PI * 2;
		const a1 = ((side + 0.5) / SIDES) * Math.PI * 2;
		const q = neck + (r - neck) * t;
		const [x0, z0, x1, z1] = [Math.cos(a0), Math.sin(a0), Math.cos(a1), Math.sin(a1)];
		const up = lift * Math.abs(across * 2 - 1) ** 2.5 * t ** 4;
		return [
			(x0 + (x1 - x0) * across) * q,
			eaves + rise * (1 - t) ** 1.55 + up,
			(z0 + (z1 - z0) * across) * q
		];
	};
	for (let k = 0; k < SIDES; k++) {
		if (c.detail) courses(c, point, k, tier);
		else
			for (let i = 0; i < down; i++)
				for (let j = 0; j < wide; j++) {
					const [u0, u1] = [j / wide, (j + 1) / wide];
					const [t0, t1] = [i / down, (i + 1) / down];
					const ring = [point(k, u0, t1), point(k, u0, t0), point(k, u1, t0), point(k, u1, t1)];
					c.flat(ring, dim(SHINGLE, 0.92 + 0.08 * (k % 2)));
				}
		eavesOf(c, point, k, tier, wide);
		if (!c.detail) continue;
		for (let i = 0; i < down; i++)
			limb(c, point(k, 1, i / down), point(k, 1, (i + 1) / down), 0.09, DARKER, 1, 6);
		bell(c, point(k, 1, 1));
	}
}

/** The edge board of one side, the boards under it, and the rafters that carry them. */
function eavesOf(c: Clay, point: Point, k: number, { eaves, roof: r, neck }: Tier, wide: number) {
	const low = (p: V3, d: number): V3 => [p[0], p[1] - d, p[2]];
	const inner = (p: V3): V3 => [(p[0] / r) * neck, eaves - 0.12, (p[2] / r) * neck];
	for (let j = 0; j < wide; j++) {
		const edge = [point(k, j / wide, 1), point(k, (j + 1) / wide, 1)] as const;
		c.flat([edge[0], edge[1], low(edge[1], 0.2), low(edge[0], 0.2)], DARKER);
		// Boards on the underside, in the shade of the roof.
		c.flat([low(edge[0], 0.2), low(edge[1], 0.2), inner(edge[1]), inner(edge[0])], WOOD, {
			shade: [0.85, 0.85, 0.5, 0.5]
		});
		if (!c.detail) continue;
		// Half sunk into the boards, so that no snow lies on them.
		const tip = low(edge[0], 0.22);
		limb(
			c,
			[tip[0] * 0.985, tip[1], tip[2] * 0.985],
			low(inner(edge[0]), 0.02),
			0.055,
			DARKER,
			1,
			4
		);
	}
}
function bell(c: Clay, [x, y, z]: V3): void {
	const cup: V2[] = [
		[0.17, -0.62],
		[0.13, -0.5],
		[0.11, -0.34],
		[0.05, -0.26],
		[0, -0.25]
	];
	c.at(x * 0.985, y - 0.1, z * 0.985, 0, () => lathe(c, cup, GOLD, { sides: 8 }));
}

/** Posts with their struts, and between them a railing of crossed laths. */
function storey(c: Clay, { floor, eaves, posts }: Tier, first: boolean): void {
	const ring = round(0, 0, posts, SIDES);
	const thick = first ? 0.3 : 0.2;
	const high = eaves - floor - 0.1;
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % SIDES]!;
		c.along(a, b, floor, (w) => {
			box(c, [0, 0, 0], [thick, high, thick], WOOD, 'up down');
			box(c, [w / 2, high - 0.32, 0], [w, 0.32, thick * 0.8], DARKER, 'none');
			if (!c.detail) return;
			for (const s of [0, 1])
				limb(c, [s ? w : 0, high - 1.1, 0], [s ? w - 0.75 : 0.75, high - 0.3, 0], 0.07, WOOD, 1, 4);
			if (first) return;
			for (const y of [0.12, 1]) box(c, [w / 2, y, 0], [w, 0.09, 0.09], WOOD, 'none');
			const n = Math.max(Math.round(w / 0.55), 1);
			for (let k = 0; k < n; k++) {
				const [p, q] = [(k * w) / n, ((k + 1) * w) / n];
				limb(c, [p, 0.16, 0], [q, 1, 0], 0.03, DARKER, 1, 4);
				limb(c, [q, 0.16, 0], [p, 1, 0], 0.03, DARKER, 1, 4);
			}
		});
	});
	if (first) return;
	cap(c, round(0, 0, posts + 0.25, SIDES), floor, WOOD);
	moulding(
		c,
		round(0, 0, posts + 0.25, SIDES),
		floor - 0.3,
		[
			[-0.2, 0],
			[0, 0],
			[0, 0.3]
		],
		DARKER
	);
}

export const turm: Model = {
	name: 'Chinesischer Turm',
	at: [1235.5, -1685.9],
	reach: 10,
	near: 130,
	make(c, ground) {
		const y = ground(1235.5, -1685.9);
		c.flood = { ground: y, reach: 20, level: 0.7 };
		c.at(1235.5, y, -1685.9, 0, () => {
			const base = round(0, 0, 8.1, SIDES);
			cap(c, base, 0.35, STONE);
			moulding(
				c,
				base,
				-1,
				[
					[0, 0],
					[0, 1.35]
				],
				STONE
			);
			TIERS.forEach((tier, i) => {
				storey(c, tier, i === 0);
				roof(c, tier);
				// The ceiling: boards under the next floor, as one sees them from the tables.
				const under = round(0, 0, tier.neck / Math.cos(Math.PI / SIDES), SIDES);
				const y = tier.eaves - 0.12;
				c.flat(
					[...under].reverse().map(([x, z]): V3 => [x, y, z]),
					DARKER
				);
			});
			// The stair winds up inside a core of boards.
			lathe(
				c,
				[
					[1.15, 0.3],
					[1.05, 20]
				],
				DARKER,
				{ sides: 8, faces: true }
			);
			const tip: V2[] = [
				[0.28, 23.4],
				[0.16, 23.7],
				[0.32, 24],
				[0.12, 24.3],
				[0.05, 25],
				[0, 25.05]
			];
			lathe(c, tip, GOLD, { sides: 8 });
		});
	}
};
