// The flume that winds round a mountain of boards: a trough on trestles, firs, a quay, and logs one
// sits in astride.
import { Vector3 } from 'three';
import { Clay, type V3 } from '../../look/clay';
import { type RideKit, rideSign } from '../../rides/kit';
import { QUAY } from '../flume';
import type { Riding } from '../kinds';
import type { Rails, Spot } from '../rails';
import { carAt, flumeLine, gone, LOG_BAR, LOG_SEATS } from '../trains';
import { beside, pillars, railing, steps, till, yardWall } from './parts';

/** How white the water runs at a spot: a little on the level, wild on the slope and in the pool. */
function whiteAt({ spots, v }: Rails, i: number): number {
	const { p, way } = spots[i % spots.length]!;
	const swift = Math.min(v[i % v.length]! / 9, 1);
	return Math.min(0.05 + 1.1 * Math.max(-way.y, 0) + (p.y < 2.2 ? 0.75 : 0.2) * swift, 0.8);
}
/** One stretch of the stream: skin.glsl.ts reads how white it is and in which of three paces it runs. */
function water(c: Clay, rails: Rails, [p, q]: readonly [Spot, Spot], ends: [number, number]): void {
	const [near, far] = ends.map((i) => i * rails.step) as [number, number];
	const swift = Math.max(...ends.map((i) => rails.v[i % rails.v.length]!));
	c.of(0, 'water').pane(
		beside(q, -0.92, 0.06),
		beside(q, 0.92, 0.06),
		beside(p, 0.92, 0.06),
		beside(p, -0.92, 0.06),
		[-0.92, far],
		[1.84, near - far]
	);
	[1, 1, 0, 0].forEach((end, k) => {
		const o = (c.corners - 4 + k) * 3;
		c.c[o] = whiteAt(rails, ends[end]!);
		c.c[o + 1] = swift > 5.5 ? 1 : swift > 3.4 ? 0.45 : 0.12;
		// One stretch passes into the next without a step in what it mirrors.
		const { x, y, z } = (end ? q : p).up;
		c.n.splice(o, 3, x, y, z);
	});
}
/** A trough of boards with water in it, on trestles; the slope is of steel. */
function trough(rails: Rails, fine: boolean): Clay {
	const c = new Clay();
	const every = fine ? 2 : 5;
	const ring = [...rails.spots.filter((_, i) => i % every === 0), rails.spots[0]!];
	for (let i = 1; i < ring.length; i++) {
		const [p, q] = [ring[i - 1]!, ring[i]!];
		for (const s of [-1, 1]) {
			const out = s * 0.94;
			c.of(0x7a5230, 'planks').leaf(
				beside(p, out, -0.22),
				beside(q, out, -0.22),
				beside(q, out, 0.36),
				beside(p, out, 0.36)
			);
			c.of(0x9b6b40, 'planks').tube([beside(p, out, 0.38), beside(q, out, 0.38)], 0.05, 4);
		}
		c.of(0x5a3a22, 'planks').quad(
			beside(p, -0.94, -0.22),
			beside(p, 0.94, -0.22),
			beside(q, 0.94, -0.22),
			beside(q, -0.94, -0.22)
		);
		const at = (i - 1) * every;
		water(c, rails, [p, q], [at, Math.min(at + every, rails.spots.length)]);
		if (!fine) continue;
		// Boards that have just been wet are dark to a hand over the water.
		for (const s of [-1, 1])
			c.of(0x2c1c10, 'planks').leaf(
				beside(p, s * 0.932, 0.04),
				beside(q, s * 0.932, 0.04),
				beside(q, s * 0.932, 0.19 + 0.05 * Math.sin(i * 2.1 + 1.3)),
				beside(p, s * 0.932, 0.19 + 0.05 * Math.sin(i * 2.1))
			);
	}
	return c;
}
function mountain(c: Clay): Clay {
	c.of(0x8d8578, 'stone').turned(
		[-10.4, 0, -2.4],
		[
			[4.6, 0],
			[4, 6],
			[3.2, 11],
			[2.4, 14],
			[0.1, 20]
		],
		9
	);
	c.of(0xe9ebec, 'stone').turned(
		[-10.4, 15.6, -2.4],
		[
			[1.9, 0],
			[0.1, 4.6]
		],
		9
	);
	for (const [x, z, h] of [
		[-23, -3, 7],
		[-21, 5, 6],
		[14, 2, 7.5],
		[19, 5, 6],
		[10, -1, 6.5],
		[-31.4, 14, 6],
		[31, -15, 8],
		[24, -16, 7],
		[-3, -18.4, 7]
	] as const) {
		c.of(0x4a3220, 'wood').tube(
			[
				[x, -0.1, z],
				[x, h * 0.3, z]
			],
			0.14,
			6
		);
		for (let k = 0; k < 4; k++)
			c.of(0x24422c, 'green').turned(
				[x, h * (0.2 + k * 0.2), z],
				[
					[h * (0.25 - k * 0.055), 0],
					[0.02, h * 0.3]
				],
				9
			);
	}
	return c;
}
function log(): Clay {
	const c = new Clay();
	const cut = (z: number, k: number): V3[] =>
		[
			[-0.5, 0.62],
			[-0.58, 0.3],
			[-0.4, 0.04],
			[0.4, 0.04],
			[0.58, 0.3],
			[0.5, 0.62]
		].map(([x, y]) => [x! * k, 0.3 + (y! - 0.3) * k, z]);
	// The bow rises before the first guest's knees: that is what one sees of one's own boat.
	const bow = (z: number, k: number, up: number): V3[] => cut(z, k).map(([x, y]) => [x, y + up, z]);
	const parts = [
		cut(-1.5, 0.86),
		cut(-1.3, 1),
		cut(1.5, 1),
		bow(1.95, 0.9, 0.1),
		bow(2.3, 0.6, 0.26)
	];
	for (let i = 1; i < parts.length; i++)
		for (let k = 1; k < 6; k++) {
			const [a, b] = [parts[i - 1]!, parts[i]!];
			c.of(0x6b4423, 'wood').leaf(a[k - 1]!, a[k]!, b[k]!, b[k - 1]!);
		}
	for (const [z, s] of [
		[-1.5, 0],
		[2.3, 4]
	] as const) {
		const e = parts[s]!;
		c.of(0xb98d58, 'wood').leaf(e[0]!, e[1]!, e[4]!, e[5]!).leaf(e[1]!, e[2]!, e[3]!, e[4]!);
		c.of(0x4a2f18).box([0, s ? 0.58 : 0.36, z], [s ? 0.24 : 0.5, 0.06, 0.05]);
	}
	// Its deck of boards, with the end of a rope and an iron ring, wet from the last ride.
	const [k0, k1, k2] = [parts[2]!, parts[3]!, parts[4]!];
	c.of(0x7c522e, 'planks');
	for (const [a, b] of [
		[k0, k1],
		[k1, k2]
	] as const)
		c.leaf(a[0]!, a[5]!, b[5]!, b[0]!);
	c.of(0x3a2414, 'wood').box([0, 0.64, 1.5], [0.98, 0.1, 0.06]);
	c.of(0x8a8c90, 'metal').tube(
		Array.from({ length: 13 }, (_, i): V3 => {
			const a = (i / 12) * Math.PI * 2;
			return [Math.cos(a) * 0.055, 0.78 + Math.sin(a) * 0.03, 2.02 + Math.sin(a) * 0.05];
		}),
		0.009,
		5
	);
	for (const s of [-1, 1])
		c.of(0x5a3820, 'wood').tube(
			parts.map((e): V3 => [e[s < 0 ? 0 : 5]![0], e[0]![1] + 0.012, e[0]![2]]),
			0.034,
			6
		);
	c.of(0x8a5a34, 'planks').box([0, 0.14, 0], [0.84, 0.03, 2.5]);
	c.of(0x3a2414).box([0, 0.3, -0.05], [0.26, 0.32, 2.5]);
	c.of(0x1f3f30, 'canvas').box([0, 0.47, -0.05], [0.32, 0.05, 2.5]);
	for (const [, , z] of LOG_SEATS)
		c.of(0x1f3f30, 'canvas').box([0, 0.66, z - 0.27], [0.4, 0.34, 0.06]);
	for (const [, , z] of LOG_SEATS) {
		c.of(0xd9d4c6, 'metal').tube(
			[
				[-0.49, 0.6, z + LOG_BAR.ahead],
				[-0.44, 0.5 + LOG_BAR.up, z + LOG_BAR.ahead],
				[0.44, 0.5 + LOG_BAR.up, z + LOG_BAR.ahead],
				[0.49, 0.6, z + LOG_BAR.ahead]
			],
			0.02,
			8
		);
	}
	return c;
}
const grown = new Vector3();
/** Two wings of torn water that rise from the bow and fall outside the trough. */
function splash(): Clay {
	const c = new Clay();
	const n = 9;
	for (const s of [-1, 1])
		for (const [wide, high, back] of [
			[1, 1, 0],
			[0.62, 1.35, 0.25]
		] as const)
			for (let i = 0; i < n; i++) {
				const at = (k: number, top: boolean): V3 => {
					const t = k / n;
					const rise = Math.sin(Math.min(t * 1.25, 1) * Math.PI) ** 0.7 * high;
					const out = 0.42 + (0.25 + 1.05 * t) * wide * (top ? 1.25 : 0.7);
					return [s * out, top ? 0.1 + 0.95 * rise : 0.02, 2 - back - t * 2.2];
				};
				c.of(0xffffff, 'spray').pane(
					at(i, false),
					at(i + 1, false),
					at(i + 1, true),
					at(i, true),
					[(i / n) * 2.4, 0],
					[2.4 / n, 1]
				);
			}
	return c;
}
export function* flume({ yard, still, move }: RideKit, _: Riding): Generator<void> {
	const line = flumeLine();
	const { rails } = line;
	const near = mountain(pillars(trough(rails, true), rails, 0x7a5230, 11, 1.7));
	yield;
	const { x, z, y, long } = QUAY;
	near.of(0x9b7a50, 'planks').box([x, y - 0.08, z + 2.32], [long, 0.16, 2.56]);
	for (const s of [-1, 1]) {
		near.of(0x6b4426, 'planks').box([x + s * (long / 2 - 0.2), y / 2, z + 2.4], [0.2, y, 2.3]);
		railing(
			near,
			[
				[x + s * 2.05, y, z + 3.55],
				[x + s * (long / 2), y, z + 3.55],
				[x + s * (long / 2), y, z + 1.1]
			],
			0x6b4426
		);
	}
	steps(near, [x - 2, x + 2], [z + 6.6, z + 3.6], [0, y]);
	yardWall(near, [32.6, 21.4], [x - 3, x + 3], 0x5a3a22, 0x2f7f9c);
	rideSign(near, 'Wildbach', [x, 5.2, 21.6], 10, 0x2f5a3a, 0xf0d06a);
	for (const s of [-4.7, 4.7]) near.of(0x5a3a22, 'planks').box([x + s, 2.5, 21.4], [0.35, 5, 0.35]);
	till(near, [x + 4.4, 0, 20.4], 0x5a3a22, 0xe8dcc0);
	const far = mountain(pillars(trough(rails, false), rails, 0x7a5230, 24, 1.7));
	yield;
	still(near, far, 180);
	yield;
	const one = yard.kind({ shape: log(), until: 260 });
	const wings = yard.kind({ shape: splash(), until: 140 });
	for (let t = 0; t < line.trains; t++) {
		const at = carAt(line, t, 0);
		move(one, at);
		// The bow throws the water of the pool aside, the higher the faster it still is.
		move(wings, (time, out) => {
			const s = gone(line, t, time);
			const high =
				rails.place(s, out).elements[13]! < 2 ? Math.min((rails.paceAt(s) - 2.6) / 5, 1) : 0;
			at(time, out);
			return out.scale(grown.setScalar(Math.max(high, 0)));
		});
	}
}
