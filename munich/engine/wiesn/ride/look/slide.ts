// The slide: a round tower of boards with a belt up to its door, stairs inside and a chute round it.
import { Clay, type V3 } from '../../look/clay';
import { pennant, ribbon } from '../../look/dress';
import { type RideKit, rideSign } from '../../rides/kit';
import type { Riding } from '../kinds';
import { TAU } from '../pace';
import { chute, SLIDE, stairAt } from '../slide';
import { lampRing, railing, ringOf, till, yardWall } from './parts';

const { core: CORE, wide: WIDE, top: TOP } = SLIDE;
const HIGH = TOP + 4.6;
const [IN, OUT] = [CORE + 0.1, CORE + WIDE + 0.1];
/** A wall round the tower between two heights, open from angle to angle. */
function drum(c: Clay, low: number, high: number, from: number, to: number, hue: number) {
	const n = Math.max(Math.round((to - from) / 0.22), 1);
	const [a, b] = [ringOf(CORE, low, n, from, to), ringOf(CORE, high, n, from, to)];
	for (let i = 0; i < n; i++)
		c.of(i % 2 ? hue : 0xe9dcc0, 'planks').leaf(a[i + 1]!, a[i]!, b[i]!, b[i + 1]!);
}
function tower(fine: boolean): Clay {
	const c = new Clay();
	const [door, head] = [(80 / 360) * TAU, (1 - (SLIDE.rounds % 1)) * TAU];
	const [low, foot] = [SLIDE.to[1], SLIDE.foot];
	drum(c, 0, low - 0.05, 0, TAU, 0xe2d2b0);
	drum(c, low - 0.05, low + 2.3, door + 0.3, door - 0.3 + TAU, 0xe2d2b0);
	drum(c, low + 2.3, TOP + foot, 0, TAU, 0xe2d2b0);
	drum(c, TOP + foot, TOP + foot + 2.1, head + 0.34, head - 0.34 + TAU, 0xe2d2b0);
	drum(c, TOP + foot + 2.1, HIGH, 0, TAU, 0xe2d2b0);
	c.of(0xb8322a).turned(
		[0, HIGH, 0],
		[
			[CORE + 0.05, -0.5],
			[CORE + 0.35, -0.2],
			[CORE + 0.35, 0.1],
			[CORE + 0.5, 0.2]
		],
		24
	);
	lampRing(c, CORE + 0.4, HIGH - 0.2);
	const cap: [number, number][] = [
		[CORE + 0.5, 0.2],
		[CORE + 0.9, 1.6],
		[CORE + 0.3, 3],
		[1.1, 4.2],
		[0.5, 5.4],
		[0.25, 6.6],
		[0.03, 8]
	];
	c.of(0xc23a28, 'metal').turned([0, HIGH, 0], cap, 24);
	pennant(c, [0, HIGH + 8, 0], 2, 1.8, 0xffffff);
	if (!fine) return c;
	// Stairs round a post, with a rail and lamps: one climbs them inside.
	c.of(0x6b4426, 'wood').tube(
		[
			[0, 0, 0],
			[0, HIGH, 0]
		],
		0.2,
		10
	);
	const n = 76;
	const rail: V3[] = [];
	for (let i = 0; i < n; i++) {
		const [t, u] = [i / n, (i + 1) / n];
		const [a, b, d, e] = [
			stairAt(t, 0.18),
			stairAt(t, CORE - 0.02),
			stairAt(u, CORE - 0.02),
			stairAt(u, 0.18)
		];
		const y = d[1] - 0.02;
		const flat = [a, b, d, e].map(([x, , z]): V3 => [x, y, z]) as [V3, V3, V3, V3];
		c.of(0x9b7a50, 'planks').leaf(...flat);
		c.leaf(flat[0], flat[1], [b[0], a[1] - 0.02, b[2]], [a[0], a[1] - 0.02, a[2]]);
		const hand = stairAt(t, 0.42);
		rail.push([hand[0], hand[1] + 0.95, hand[2]]);
		if (i % 4 === 0)
			c.of(0xb8322a, 'metal').tube([hand, [hand[0], hand[1] + 0.95, hand[2]]], 0.018, 5);
		if (i % 7 === 3) {
			const at = stairAt(t, CORE - 0.12);
			c.of(0xffd9a0, 'glow').box([at[0], at[1] + 2.1, at[2]], [0.12, 0.16, 0.12]);
		}
	}
	c.of(0xb8322a, 'metal').tube(rail, 0.024, 7);
	return c;
}
/** The chute: a floor of polished boards that leans in, walls on both sides, lamps on the rim. */
function spiral(c: Clay, fine: boolean): Clay {
	const n = fine ? 150 : 54;
	const cut = (t: number) => {
		const q = (r: number, y: number): V3 => {
			const [x, h, z] = chute(t, r);
			return [x, h + y, z];
		};
		return [
			q(IN, 0.02),
			q(IN + 0.45, -0.03),
			q(OUT - 0.2, 0),
			q(OUT, 0.16),
			q(OUT + 0.06, 0.72)
		] as const;
	};
	for (let i = 0; i < n; i++) {
		const [a, b] = [cut(i / n), cut((i + 1) / n)];
		for (let k = 0; k < 3; k++)
			c.of(k === 1 ? 0xd8a860 : 0xc98a3c, 'wood').leaf(a[k]!, a[k + 1]!, b[k + 1]!, b[k]!);
		c.of(i % (n / 25) < n / 50 ? 0xb8322a : 0xf0ead8).leaf(a[3], b[3], b[4], a[4]);
		const under = (p: V3): V3 => [p[0], p[1] - 0.32, p[2]];
		c.of(0x7d5a36, 'planks').quad(under(a[0]), under(b[0]), under(b[3]), under(a[3]));
		if (fine && i % 12 === 5) {
			const [x, y, z] = under(a[3]);
			// Far enough out that nobody leaning into the bend comes near them.
			const [u, v] = [x * 1.12, z * 1.12];
			// No post where the belt goes up, nor on the way out of the chute.
			if (!(Math.abs(u - 0.47) < 1 && v > 0) && !(u > 2.6 && v > 0))
				c.of(0x6b4426, 'planks').tube(
					[
						[u, -0.2, v],
						[u, y, v]
					],
					0.08,
					7
				);
			// Nor a strut before the eyes of whoever comes up the belt.
			if (y > 5 || v < 0 || Math.abs(u - 0.6) > 1.2)
				c.tube(
					[
						[(x / OUT) * CORE, y - 0.5, (z / OUT) * CORE],
						[u, y, v]
					],
					0.05,
					5
				);
		}
	}
	if (!fine) return c;
	const rim = Array.from({ length: n + 1 }, (_, i): V3 => {
		const [x, y, z] = chute(i / n, OUT + 0.1);
		return [x, y + 0.72, z];
	});
	c.of(0xf0ead8, 'metal').tube(rim, 0.035, 7);
	return ribbon(c.of(0xffc46a, 'bulbs'), rim, [0, 0.22, 0]);
}
/** What the chute runs out on, and the belt up to the door. */
function ways(c: Clay): Clay {
	const [mid, y] = [(IN + OUT) / 2 + 0.12, SLIDE.foot - 0.1];
	c.of(0xd8a860, 'wood').box([mid, y - 0.05, 2.9], [1.5, 0.1, 5.8]);
	c.of(0x2c5f94, 'canvas').box([mid, y + 0.02, 6.6], [2, 0.06, 1.7]);
	c.of(0x7d5a36, 'planks').box([mid, (y - 0.1) / 2, 3.8], [1.9, y - 0.1, 7.2]);
	for (const s of [-1, 1]) c.of(0xb8322a).box([mid + s * 0.8, y + 0.22, 2.7], [0.07, 0.5, 5.2]);
	const [a, b] = [SLIDE.from, SLIDE.to];
	const [x, end] = [a[0], a[2] + 1];
	c.of(0x2a2a2c, 'canvas');
	c.leaf(
		[x - 0.36, a[1], end],
		[x + 0.36, a[1], end],
		[x + 0.36, a[1], a[2]],
		[x - 0.36, a[1], a[2]]
	);
	c.leaf(
		[x - 0.36, a[1], a[2]],
		[x + 0.36, a[1], a[2]],
		[x + 0.36, b[1], b[2]],
		[x - 0.36, b[1], b[2]]
	);
	for (const s of [-1, 1]) {
		const u = x + s * 0.44;
		c.of(0xb8322a, 'metal').tube(
			[
				[u, a[1], end],
				[u, a[1], a[2]],
				[u, b[1], b[2]]
			],
			0.07,
			8
		);
		railing(
			c,
			[
				[u, a[1], end],
				[u, a[1], a[2]],
				[u, b[1], b[2] + 0.1]
			],
			0xe8c25a,
			0.95
		);
		for (const t of [0.35, 0.75]) {
			const [h, z] = [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
			c.of(0x6b4426, 'planks').tube(
				[
					[u, 0, z],
					[u, h, z]
				],
				0.06,
				6
			);
		}
	}
	return c;
}
const mat = (): Clay => {
	const c = new Clay().of(0x7a5a30, 'canvas').box([0, 0.03, 0.3], [0.52, 0.05, 1.15]);
	for (const s of [-1, 1])
		c.of(0x3a2a18).tube(
			[
				[s * 0.2, 0.06, 0.22],
				[s * 0.2, 0.1, 0.36],
				[s * 0.2, 0.06, 0.5]
			],
			0.014,
			6
		);
	return c;
};
export function slide({ yard, still, move }: RideKit, ride: Riding): void {
	const front = (fine: boolean) => board(ways(spiral(tower(fine), fine)));
	still(front(true), front(false), 110);
	const one = yard.kind({ shape: mat(), until: 120 });
	for (const { at } of [...ride.carriers, ...ride.mates.map((q) => q.body)]) move(one, at);
}
/** The panels round it, the till and the name. */
function board(c: Clay): Clay {
	yardWall(c, [8.4, 8.4], [-1.6, 5.2], 0xb8322a, 0xf0ead8);
	till(c, [6.5, 0, 7.4], 0xb8322a, 0xf0ead8);
	rideSign(c, 'Himmelsrutsche', [0.75, 4.6, 8.62], 8.8, 0x8c241d, 0xe8c25a);
	for (const x of [-3.9, 5.4]) c.of(0xe8c25a).box([x, 2.3, 8.4], [0.25, 4.6, 0.25]);
	return c;
}
