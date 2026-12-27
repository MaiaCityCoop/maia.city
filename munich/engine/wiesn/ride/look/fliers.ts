// The chain carousel: a painted crown that rises as it turns, forty-eight seats on their chains;
// and the swing boats under their long beam.
import { Color } from 'three';
import { Clay, type V2, type V3 } from '../../look/clay';
import { arc, garland, lampBand, ribbon } from '../../look/dress';
import { hoarding, type RideKit, rideSign } from '../../rides/kit';
import { BENCH, BOATS, boatAt } from '../boats';
import { FLYER, flyerWorld, seatAt } from '../flyer';
import type { Riding } from '../kinds';
import { TAU } from '../pace';
import { lampRing, railing, ringOf, steps, straight, till } from './parts';

const CHAIN = FLYER.chain;
/** The crown, told from three quarters of a metre over the hooks. */
function crown(): Clay {
	const c = new Clay();
	const [r, n] = [6.6, 18];
	for (let i = 0; i < n; i++) {
		const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
		const p = (t: number, by: number, h: number): V3 => [Math.cos(t) * by, h, Math.sin(t) * by];
		const hue = i % 2 ? 0xb8322a : 0xf0e6cc;
		c.of(hue, 'ornament').pane(
			p(b, r, -0.55),
			p(a, r, -0.55),
			p(a, r + 0.35, 0.7),
			p(b, r + 0.35, 0.7),
			[0, 0],
			[2.6, 1.3]
		);
		c.of(i % 2 ? 0xb8322a : 0xefe7d3, 'canvas').quad(
			p(b, r + 0.35, 0.7),
			p(a, r + 0.35, 0.7),
			p(a, 0.7, 2.9),
			p(b, 0.7, 2.9)
		);
		c.of(i % 2 ? 0x7d2a22 : 0xd8c8a4, 'planks').quad(
			p(a, r, -0.55),
			p(b, r, -0.55),
			p(b, 1, -0.3),
			p(a, 1, -0.3)
		);
		const spoke = [p(a, 1.3, -0.36), p(a, r - 0.1, -0.6)];
		ribbon(c.of(0xffc46a, 'bulbs'), spoke, [-Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2]);
	}
	c.of(0x9a9890, 'metal');
	for (const by of FLYER.rings) c.tube(ringOf(by, -0.72, 48), 0.045, 6);
	for (let i = 0; i < 16; i++) {
		const a = (i / 16) * TAU;
		c.tube(
			[
				[Math.cos(a) * 0.9, -0.5, Math.sin(a) * 0.9],
				[Math.cos(a) * 6.3, -0.68, Math.sin(a) * 6.3]
			],
			0.05,
			5
		);
	}
	lampRing(c, r + 0.4, 0.76, 0xffc46a, 0.28);
	lampRing(c, r + 0.05, -0.62);
	c.of(0xe8c25a, 'metal').turned(
		[0, 2.8, 0],
		[
			[0.8, 0],
			[0.95, 0.5],
			[0.3, 1.1],
			[0.05, 2]
		],
		14
	);
	// The mast inside the column goes up with it.
	return c.of(0xd9d4c6, 'metal').turned(
		[0, -6.6, 0],
		[
			[0.82, 0],
			[0.82, 6.4]
		],
		16
	);
}
function column(): Clay {
	const c = new Clay();
	c.of(0xb0a894, 'planks').turned(
		[0, 0, 0],
		[
			[9, 0],
			[9, FLYER.floor],
			[0.1, FLYER.floor + 0.005]
		],
		40,
		true
	);
	straight(c);
	c.of(0xf0e6cc, 'ornament').turned(
		[0, 0.35, 0],
		[
			[1.5, 0],
			[1.5, 2.6]
		],
		16
	);
	c.of(0x8fa3ac, 'window').turned(
		[0, 1, 0],
		[
			[1.52, 0],
			[1.52, 1.3]
		],
		16
	);
	c.of(0xb8322a).turned(
		[0, 2.95, 0],
		[
			[1.7, 0],
			[1.7, 0.3],
			[1, 0.5]
		],
		16
	);
	c.of(0xe8c25a, 'metal').turned(
		[0, 3.4, 0],
		[
			[1, 0],
			[0.9, 1.9],
			[1.05, 2.1]
		],
		16
	);
	lampRing(c, 1.74, 3.06, 0xffc46a, 0.2);
	steps(c, [-2.5, 2.5], [9.8, 8.8], [0, FLYER.floor]);
	hoarding(c, [13, 13], 0xb8322a, 0xf0e6cc, 5);
	till(c, [4, 0, 12], 0xb8322a, 0xf0e6cc);
	rideSign(c, 'Kettenflieger', [0, 4.4, 13.2], 8, 0x8c241d, 0xe8c25a);
	for (const x of [-3.8, 3.8]) c.of(0xe8c25a).box([x, 2.2, 13], [0.26, 4.4, 0.26]);
	return c;
}
/** A seat below its chains, told from the hook down: links near by, wires further off. */
function seat(fine: boolean): Clay {
	const c = new Clay();
	const y = -CHAIN;
	c.of(0xa8a69e, 'metal');
	for (const s of [-1, 1]) {
		const split: V3 = [s * 0.262, y + 1.02, 0];
		c.tube([[s * 0.09, 0, 0], split], fine ? 0.008 : 0.012, 4);
		c.tube([split, [s * 0.265, y + 0.03, 0.2]], fine ? 0.008 : 0.012, 4);
		c.tube([split, [s * 0.265, y + 0.03, -0.2]], fine ? 0.008 : 0.012, 4);
		if (!fine) continue;
		// Every link lies across the one before it.
		for (let k = 0; k < 26; k++) {
			const t = k / 26;
			const at: V3 = [s * (0.262 - 0.05 * t), y + 1.02 + t * 1.5, 0];
			c.box(at, k % 2 ? [0.026, 0.05, 0.008] : [0.008, 0.05, 0.026]);
		}
		for (let k = 1; k < 17; k++) {
			const t = k / 17;
			for (const z of [-0.2, 0.2])
				c.box(
					[s * 0.264, y + 1.02 - t * 0.99, z * t],
					k % 2 ? [0.024, 0.046, 0.008] : [0.008, 0.046, 0.024]
				);
		}
	}
	c.of(0xffffff, 'planks', true).box([0, y - 0.03, 0], [0.52, 0.05, 0.42]);
	c.box([0, y + 0.26, -0.21], [0.54, 0.36, 0.035]);
	c.of(0xb9b4a6, 'metal').box([0, y - 0.065, 0], [0.56, 0.02, 0.1]);
	for (const s of [-1, 1]) c.box([s * 0.265, y + 0.24, 0], [0.02, 0.02, 0.4]);
	// The bar before one's belly.
	return c.of(0xc9c4b6, 'metal').tube(
		[
			[-0.265, y + 0.25, 0.2],
			[0.265, y + 0.25, 0.2]
		],
		0.013,
		6
	);
}
export function chains({ yard, still, move }: RideKit, _: Riding): void {
	still(column());
	move(yard.kind({ shape: crown(), until: 1e6 }), flyerWorld);
	const one = yard.kind({ shape: seat(true), until: 6.4 }, { shape: seat(false), until: 220 });
	const hues = [new Color(0xb8322a), new Color(0xe8c25a), new Color(0x2c5f94)];
	for (let i = 0; i < FLYER.seats; i++) move(one, seatAt(i), hues[i % 3]);
}

const { pivot: PIVOT, keel: KEEL } = BOATS;
const RIM: readonly V2[] = [
	[-1.95, 0.98],
	[-1.6, 0.42],
	[-1.1, 0.12],
	[-0.4, 0],
	[0.4, 0],
	[1.1, 0.12],
	[1.6, 0.42],
	[1.95, 0.98]
];
function boat(): Clay {
	const c = new Clay();
	const y = -KEEL;
	const top = (z: number) => y + 0.72 + 0.34 * (z / 1.95) ** 2;
	for (let i = 1; i < RIM.length; i++) {
		const [[z0, y0], [z1, y1]] = [RIM[i - 1]!, RIM[i]!];
		c.of(0xffffff, 'paint', true);
		for (const s of [-1, 1]) {
			c.leaf(
				[s * 0.36, y + y0, z0],
				[s * 0.36, y + y1, z1],
				[s * 0.42, top(z1), z1],
				[s * 0.42, top(z0), z0]
			);
			c.of(0xe8c25a, 'metal').tube(
				[
					[s * 0.42, top(z0), z0],
					[s * 0.42, top(z1), z1]
				],
				0.025,
				6
			);
			c.of(0xffffff, 'paint', true);
		}
		c.leaf([-0.36, y + y0, z0], [0.36, y + y0, z0], [0.36, y + y1, z1], [-0.36, y + y1, z1]);
	}
	c.of(0x9b7a50, 'planks').box([0, y + 0.2, 0], [0.7, 0.04, 2.5]);
	for (const s of [-1, 1]) {
		c.of(0x8a5a34, 'wood').box([0, BENCH.up - 0.03, s * BENCH.out], [0.72, 0.05, 0.36]);
		c.box([0, BENCH.up + 0.3, s * (BENCH.out + 0.27)], [0.72, 0.5, 0.04]);
		for (const z of [-1, 1]) {
			c.of(0xe8e4d8, 'metal').tube(
				[
					[s * 0.36, y + 0.35, z * 0.95],
					[s * 0.2, -0.1, z * 0.1]
				],
				0.016,
				8
			);
		}
		c.of(0xd9d4c6, 'metal').tube(
			[
				[s * 0.2, -0.1, -0.12],
				[s * 0.2, 0, 0],
				[s * 0.2, -0.1, 0.12]
			],
			0.04,
			6
		);
	}
	return c;
}
/** The trestles between the swings, and the beam they all hang from. */
function trestles(c: Clay): void {
	for (let k = 0; k <= 7; k++) {
		const x = -11.2 + k * BOATS.each;
		c.of(0x2f6a48, 'metal').tube(
			[
				[x, 0.4, -2.6],
				[x, PIVOT, 0],
				[x, 0.4, 2.6]
			],
			0.1,
			8
		);
		c.tube(
			[
				[x, 2.4, -1.72],
				[x, 2.4, 1.72]
			],
			0.05,
			6
		);
	}
	c.of(0x2f6a48, 'metal').tube(
		[
			[-11.3, PIVOT, 0],
			[11.3, PIVOT, 0]
		],
		0.12,
		10
	);
}
function boatHouse(): Clay {
	const c = new Clay();
	const y = BOATS.floor;
	c.of(0x9b8d74, 'planks').box([0, y / 2, 0], [27, y, 11]);
	steps(c, [-13, 13], [6.7, 5.5], [0, y]);
	trestles(c);
	c.of(0xe9dfc4, 'ornament').pane(
		[-13, y, -4.8],
		[13, y, -4.8],
		[13, 7.6, -4.8],
		[-13, 7.6, -4.8],
		[0, 0],
		[26, 7.8]
	);
	const front: V2[] = [
		[-13.4, 7],
		...arc([-13.4, 7], [13.4, 7], 2.6, 14),
		[13.4, 7],
		[13.4, 6.2],
		[-13.4, 6.2]
	];
	c.of(0x2f6a48).plate(front, 5, 0.25);
	lampBand(c, arc([-13.4, 7], [13.4, 7], 2.6, 14), 5.05, 0xf0ead8, 0xffc46a);
	lampBand(
		c,
		[
			[-13.4, 6.25],
			[13.4, 6.25]
		],
		5.05,
		0xf0ead8
	);
	rideSign(c, 'Schiffschaukel', [0, 8, 5.3], 8, 0x2f6a48, 0xe8c25a);
	c.of(0xe9e2cf, 'canvas').leaf(
		[-13.4, 7.05, 5],
		[13.4, 7.05, 5],
		[13.4, 7.7, -5],
		[-13.4, 7.7, -5]
	);
	for (const x of [-13.2, 13.2]) c.of(0xf0ead8).box([x, 3.4, 4.9], [0.4, 6.8, 0.4]);
	for (const s of [-1, 1])
		railing(
			c,
			[
				[s * 13.3, y, 5.3],
				[s * 13.3, y, -4.6]
			],
			0xf0ead8
		);
	for (let k = 0; k < 7; k++)
		c.of(0x3a2c20, 'planks').box([(k - 3) * BOATS.each, y + 0.08, 0], [0.5, 0.16, 1.3]);
	garland(c, [-13, 6.1], [13, 6.1], 5.1, 10, 0.5);
	return c;
}
export function boats({ yard, still, move }: RideKit, _: Riding): void {
	still(boatHouse());
	const one = yard.kind({ shape: boat(), until: 260 });
	const hues = [0xb8322a, 0x2c5f94, 0xe0a92c, 0x2f7a4a, 0xa8506e, 0xe6dcc0];
	for (let k = 0; k < BOATS.count; k++) move(one, boatAt(k), new Color(hues[k % 6]));
}
