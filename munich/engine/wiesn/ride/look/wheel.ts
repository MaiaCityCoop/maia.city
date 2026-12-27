// The big wheel, built round its cabins: a white rim of lattice, spokes with lamps, two pairs of
// legs, a deck with a slot for the cabins, and forty round gondolas one can sit in.
import { Color, Matrix4 } from 'three';
import { Clay, type V3 } from '../../look/clay';
import { ribbon } from '../../look/dress';
import type { Mover, RideKit } from '../../rides/kit';
import { rideSign } from '../../rides/kit';
import { AXLE } from '../../rides/wheel';
import { WHEEL } from '../../site';
import type { Riding } from '../kinds';
import { TAU } from '../pace';
import { FLOOR, leaves, turned, WHEELS } from '../wheel';
import { railing, ringOf, steps } from './parts';

const { r, cabins } = WHEEL;
const [HALF, IN] = [1.5, r - 2];
const WHITE = 0xe9e8e4;
const on = (a: number, by: number, z: number): V3 => [Math.cos(a) * by, Math.sin(a) * by, z];
const ring = (by: number, z: number, n: number = cabins): V3[] =>
	Array.from({ length: n + 1 }, (_, i) => on((i / n) * TAU, by, z));

function spokes(c: Clay, i: number, fine: boolean): void {
	const a = (i / cabins) * TAU;
	for (const z of [-HALF, HALF]) {
		c.of(WHITE, 'metal').tube([on(a, 1.2, z * 1.5), on(a, IN, z)], 0.075, fine ? 6 : 3);
		const over: V3 = [-Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0];
		const lit = Array.from({ length: 5 }, (_, k) => on(a, 2 + ((IN - 2) * k) / 4, z * 1.12));
		ribbon(c.of(i % 4 ? 0xffc46a : 0xff5a28, 'bulbs'), lit, over);
	}
}
function rim(fine: boolean): Clay {
	const c = new Clay();
	const sides = fine ? 8 : 3;
	c.of(WHITE, 'metal');
	for (const z of [-HALF, HALF]) {
		c.tube(ring(r, z, fine ? 120 : 40), 0.1, sides);
		c.tube(ring(IN, z, fine ? 120 : 40), 0.08, sides);
		c.tube(ring(r * 0.56, z * 0.7, 40), 0.05, 4);
	}
	for (let i = 0; i < cabins; i++) {
		const [a, b] = [(i / cabins) * TAU, ((i + 0.5) / cabins) * TAU];
		const next = ((i + 1) / cabins) * TAU;
		// The pins of the cabins sit between two lattices.
		c.of(WHITE, 'metal').tube([on(b, r, -HALF), on(b, r, HALF)], 0.05, fine ? 8 : 3);
		c.tube([on(a, IN, -HALF), on(a, IN, HALF)], 0.05, 4);
		if (fine)
			for (const z of [-HALF, HALF]) c.tube([on(a, IN, z), on(b, r, z), on(next, IN, z)], 0.045, 5);
		if (i % 2 === 0) spokes(c, i, fine);
	}
	for (const [by, hue] of [
		[r, 0xffd28a],
		[IN, 0xff3c28]
	] as const)
		for (const z of [-HALF - 0.14, HALF + 0.14]) {
			const path = ring(by, z, 80);
			for (let i = 1; i < path.length; i++) {
				const a = ((i - 0.5) / 80) * TAU;
				const over: V3 = [Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0];
				ribbon(c.of(hue, 'bulbs'), [path[i - 1]!, path[i]!], over);
			}
		}
	return c.of(0xb8322a, 'metal').tube(
		[
			[0, 0, -2.6],
			[0, 0, 2.6]
		],
		1.1,
		18
	);
}

function legs(fine: boolean): Clay {
	const c = new Clay();
	for (const z of [-1, 1]) {
		for (const x of [-1, 1]) {
			const [foot, head]: [V3, V3] = [
				[x * 10.5, -0.2, z * 6.2],
				[x * 0.5, AXLE, z * 2.9]
			];
			c.of(WHITE, 'metal').tube([foot, head], [0.45, 0.3], fine ? 10 : 4);
			const lit = [foot, head].map(([a, b, d]): V3 => [a, b, d + z * 0.46]);
			ribbon(c.of(0xffc46a, 'bulbs'), lit, [0.4, 0, 0]);
			c.of(0x8a8a86, 'rust').box([x * 10.5, 0.1, z * 6.2], [2, 0.5, 2]);
		}
		for (const at of [0.34, 0.66]) {
			const [x, y, d] = [10.5 - 10 * at, AXLE * at, z * (6.2 - 3.3 * at)];
			c.of(WHITE, 'metal').tube(
				[
					[-x, y, d],
					[x, y, d]
				],
				0.16,
				6
			);
		}
		c.of(0xb8322a, 'metal').tube(
			[
				[0, AXLE, z * 2.6],
				[0, AXLE, z * 3.3]
			],
			1.5,
			20
		);
		deck(c, z);
	}
	return c;
}
/** One side of the platform: boards, steps in the middle, railings, two booths with golden caps. */
function deck(c: Clay, z: number): void {
	const y = WHEELS.floor;
	c.of(0xa59478, 'planks').box([0, y / 2, z * 2.95], [17, y, 3.3]);
	c.of(0xb8322a).box([-5.45, y / 2, z * 4.63], [6.1, y, 0.06]);
	c.box([5.45, y / 2, z * 4.63], [6.1, y, 0.06]);
	c.of(0xf0c542).box([0, y + 0.012, z * 1.42], [17, 0.02, 0.14]);
	if (z < 0) steps(c, [-2.4, 2.4], [-6.6, -4.6], [0, y]);
	else steps(c, [-2.4, 2.4], [6.6, 4.6], [0, y]);
	for (const s of [-1, 1]) {
		railing(
			c,
			[
				[s * 2.45, y, z * 4.5],
				[s * 8.4, y, z * 4.5],
				[s * 8.4, y, z * 1.4]
			],
			WHITE
		);
		railing(
			c,
			[
				[s * 2.45, 0, z * 6.5],
				[s * 2.45, y, z * 4.6]
			],
			WHITE
		);
		c.of(0x2c5f94, 'planks').box([s * 6.6, y + 1.35, z * 3.2], [2.3, 2.7, 1.9]);
		c.of(0xf0ead8).box([s * 6.6, y + 1.7, z * 4.17], [1.5, 0.95, 0.05]);
		c.of(0x2a2620, 'glow').box([s * 6.6, y + 1.7, z * 4.19], [1.3, 0.78, 0.04]);
		c.of(0xe8c25a, 'metal').turned(
			[s * 6.6, y + 2.7, z * 3.2],
			[
				[1.7, 0],
				[0.7, 0.7],
				[0.05, 1.6]
			],
			10
		);
	}
}
function board(): Clay {
	const c = new Clay();
	const front = new Clay();
	rideSign(front, 'Riesenrad', [0, 5.9, 4.8], 9, 0xb8322a, 0xe8c25a);
	for (const x of [-4.4, 4.4]) front.of(0xe8c25a, 'metal').box([x, 2.9, 4.7], [0.2, 5.8, 0.2]);
	return c.join(front, new Matrix4()).join(front, new Matrix4().makeRotationY(Math.PI));
}

/** Half the width of the opening in a cabin's wall, radians, seen from its middle. */
const GAP = 0.4;
const R = 1.2;
/** A band of the round wall from angle to angle, both sides of it. */
function wall(c: Clay, by: number, low: number, high: number, n: number, from: number, to: number) {
	const [a, b] = [ringOf(by, low, n, from, to), ringOf(by, high, n, from, to)];
	for (let i = 0; i < n; i++) c.leaf(a[i + 1]!, a[i]!, b[i]!, b[i + 1]!);
}
function cabin(fine: boolean): Clay {
	const c = new Clay();
	const n = fine ? 28 : 8;
	// The way in is towards -z: a quarter turn back.
	const [from, to] = [-TAU / 4 + GAP, (TAU * 3) / 4 - GAP];
	c.of(0xffffff, 'metal', true);
	wall(c, R, FLOOR - 0.05, FLOOR + 0.86, n, from, to);
	c.turned(
		[0, FLOOR - 0.2, 0],
		[
			[0.3, 0],
			[1, 0.03],
			[R, 0.16]
		],
		n
	);
	c.of(0xf0ead8, 'metal').tube(ringOf(R, FLOOR + 0.9, n, from, to), 0.036, fine ? 8 : 4);
	c.of(0x8d7a5c, 'planks').turned(
		[0, FLOOR, 0],
		[
			[R - 0.01, 0],
			[0.01, 0.001]
		],
		n
	);
	roof(c, n);
	if (!fine) return c;
	// Boards along the wall inside, and a bench round three sides of it.
	c.of(0xe6dcc2, 'planks');
	wall(c, R - 0.025, FLOOR + 0.01, FLOOR + 0.84, n, from, to);
	const [b0, b1] = [from + 0.5, to - 0.5];
	c.of(0x8a5a34, 'wood');
	const [front, back] = [
		ringOf(0.72, FLOOR + 0.42, 24, b0, b1),
		ringOf(R - 0.03, FLOOR + 0.42, 24, b0, b1)
	];
	for (let i = 0; i < 24; i++) {
		c.quad(front[i]!, back[i]!, back[i + 1]!, front[i + 1]!);
		const [p, q] = [front[i]!, front[i + 1]!];
		c.leaf(p, q, [q[0], FLOOR + 0.35, q[2]], [p[0], FLOOR + 0.35, p[2]]);
		if (i % 6 === 3) c.box([p[0] * 0.98, FLOOR + 0.2, p[2] * 0.98], [0.05, 0.4, 0.05]);
	}
	return c;
}
function roof(c: Clay, n: number): void {
	const low = -0.56;
	for (let k = 0; k < 6; k++) {
		const a = -TAU / 4 + GAP + (k / 5) * (TAU - 2 * GAP);
		const [x, z] = [Math.cos(a) * (R - 0.02), Math.sin(a) * (R - 0.02)];
		c.of(0xf0ead8, 'metal').tube(
			[
				[x, FLOOR + 0.9, z],
				[x, low + 0.05, z]
			],
			0.022,
			6
		);
	}
	const top: [number, number][] = [
		[1.36, 0],
		[1.3, 0.1],
		[0.75, 0.32],
		[0.1, 0.5]
	];
	c.of(0xffffff, 'metal', true).turned([0, low, 0], top, n);
	c.of(0xf0e6cc, 'planks').turned([0, low - 0.02, 0], [...top].reverse(), n);
	c.of(0xffb450, 'glow').turned(
		[0, low - 0.03, 0],
		[
			[1.365, 0],
			[1.395, 0.035],
			[1.365, 0.07]
		],
		n
	);
	c.of(0xffd9a0, 'glow').turned(
		[0, low + 0.2, 0],
		[
			[0.02, 0],
			[0.09, 0.06],
			[0.02, 0.14]
		],
		8
	);
	c.of(0xdedad0, 'metal').tube(
		[
			[0, low + 0.42, 0],
			[0, 0.02, 0]
		],
		0.07,
		8
	);
	c.tube(
		[
			[0, 0, -0.2],
			[0, 0, 0.2]
		],
		0.12,
		10
	);
}
/** The little gate in the wall, hinged at one side: its hinge is at nought. */
function gate(): Clay {
	const c = new Clay();
	const wide = 2 * R * Math.sin(GAP) - 0.03;
	c.of(0xf0ead8, 'metal');
	for (const y of [0.1, 0.88])
		c.tube(
			[
				[0, y, 0],
				[wide, y, 0]
			],
			0.022,
			6
		);
	for (let k = 0; k <= 6; k++) {
		const x = (wide * k) / 6;
		c.tube(
			[
				[x, 0.1, 0],
				[x, 0.88, 0]
			],
			0.013,
			5
		);
	}
	return c;
}

const HUES = [0xb8322a, 0x2c5f94, 0xe0a92c, 0x2f7a4a];
export function* wheel({ yard, still, move }: RideKit, ride: Riding): Generator<void> {
	const stand = legs(true).join(board(), new Matrix4());
	yield;
	still(stand, legs(false).join(board(), new Matrix4()), 260);
	yield;
	const fine = rim(true);
	yield;
	const turning = yard.kind({ shape: fine, until: 220 }, { shape: rim(false), until: 1e6 });
	move(turning, (time, m) => m.makeRotationZ(-turned(time) - TAU / 4).setPosition(0, AXLE, 0));
	yield;
	const hung = yard.kind({ shape: cabin(true), until: 24 }, { shape: cabin(false), until: 1e6 });
	yield;
	const swing = yard.kind({ shape: gate(), until: 40 });
	const bodies = new Set(ride.mates.map((q) => q.body.at));
	const own = new Matrix4();
	const hinge: V3 = [-R * Math.sin(GAP), FLOOR, -R * Math.cos(GAP)];
	[...bodies].forEach((at, i) => {
		move(hung, at as Mover['at'], new Color(HUES[i % 4]));
		move(swing, (time, m) => {
			own.makeRotationY(1.75 * leaves(i, time)).setPosition(...(hinge as [number, number, number]));
			return at(time, m).multiply(own);
		});
	});
}
