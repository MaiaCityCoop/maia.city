// The devil's disc in its padded round, and the crinoline with its band in the middle: both under a
// roof of canvas on posts.
import { Color, type Matrix4 } from 'three';
import { Clay, type V3 } from '../../look/clay';
import { garland } from '../../look/dress';
import { hoarding, type RideKit, rideSign } from '../../rides/kit';
import { BENCHES, carriageAt, SKIRT, skirtAt } from '../crinoline';
import { DISC, discAt } from '../disc';
import type { Riding } from '../kinds';
import { TAU } from '../pace';
import { band } from './band';
import { lampRing, railing, ringOf, steps, straight } from './parts';

/** A round roof of canvas in two colours, with a valance and lamps; seen from below as well. */
function roof(c: Clay, r: number, y: number, rise: number, hues: readonly [number, number]): Clay {
	const n = 24;
	for (let i = 0; i < n; i++) {
		const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
		const p = (t: number, by: number, h: number): V3 => [Math.cos(t) * by, y + h, Math.sin(t) * by];
		const mid = [p(b, r * 0.5, rise * 0.62), p(a, r * 0.5, rise * 0.62)] as const;
		c.of(hues[i % 2]!, 'canvas').leaf(p(b, r, 0), p(a, r, 0), mid[1], mid[0]);
		c.leaf(mid[0], mid[1], p(a, 0.35, rise), p(b, 0.35, rise));
		c.of(hues[(i + 1) % 2]!, 'canvas').leaf(
			p(b, r + 0.02, -0.5),
			p(a, r + 0.02, -0.5),
			p(a, r, 0.02),
			p(b, r, 0.02)
		);
	}
	lampRing(c, r + 0.08, y - 0.14, 0xffc46a, 0.24);
	c.of(0xe8c25a, 'metal').turned(
		[0, y + rise - 0.1, 0],
		[
			[0.6, 0],
			[0.5, 0.4],
			[0.1, 0.9],
			[0.03, 1.7]
		],
		12
	);
	return c;
}
function posts(c: Clay, r: number, y: number, hue: number, n = 12): Clay {
	for (let i = 0; i < n; i++) {
		const a = ((i + 0.5) / n) * TAU;
		const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
		c.of(hue).tube(
			[
				[x, 0, z],
				[x, y, z]
			],
			0.09,
			8
		);
		c.of(0xe8c25a, 'metal').tube(
			[
				[x * 0.9, y - 0.12, z * 0.9],
				[x, y - 0.9, z]
			],
			0.035,
			5
		);
	}
	return c;
}
function sign(c: Clay, name: string, half: number, ground: number): Clay {
	rideSign(c, name, [0, 4.7, half + 0.2], 7.6, ground, 0xe8c25a);
	for (const x of [-3.6, 3.6]) c.of(0xe8c25a).box([x, 2.35, half], [0.24, 4.7, 0.24]);
	return c;
}

function arena(): Clay {
	const c = new Clay();
	const { r, rim, floor } = DISC;
	c.of(0xa08a68, 'planks').turned(
		[0, 0, 0],
		[
			[8, 0],
			[8, floor],
			[r + 0.04, floor + 0.004]
		],
		44,
		true
	);
	straight(c);
	c.of(0x3a2a1c).turned(
		[0, floor, 0],
		[
			[r + 0.04, 0],
			[r + 0.03, 0.12]
		],
		44
	);
	// A sausage of red leather round the ring, open to the front.
	const gap = 0.36;
	const [from, to] = [TAU / 4 + gap, TAU * 1.25 - gap];
	c.of(0x8c2a24, 'canvas').tube(ringOf(rim + 0.12, floor + 0.24, 48, from, to), 0.24, 12);
	c.of(0xe8c25a, 'metal').tube(ringOf(rim + 0.12, floor + 0.49, 48, from, to), 0.02, 5);
	// Benches in two rows for whoever only laughs.
	for (const [by, y] of [
		[5.4, floor],
		[6.8, floor + 0.35]
	] as const) {
		c.of(0x8a5a34, 'wood');
		const [a, b] = [ringOf(by, y + 0.46, 40, from, to), ringOf(by + 0.34, y + 0.46, 40, from, to)];
		for (let i = 0; i < 40; i++) {
			c.leaf(a[i + 1]!, a[i]!, b[i]!, b[i + 1]!);
			if (i % 5 === 2) c.box([b[i]![0], y + 0.22, b[i]![2]], [0.08, 0.44, 0.08]);
		}
	}
	railing(c, ringOf(7.9, floor, 30, from, to), 0xf0ead8);
	steps(c, [-2.6, 2.6], [8.8, 7.7], [0, floor]);
	roof(posts(c, 8.2, 4.6, 0x7a1f2b), 9.2, 4.6, 3.4, [0x8c241d, 0xefe7d3]);
	// The heavy ball on its rope that knocks over whoever stays too long hangs tied up under the roof.
	c.of(0x6b4426).tube(
		[
			[0, 7.6, 0],
			[1.6, 5.9, -1.4]
		],
		0.02,
		5
	);
	c.of(0x3f2f22, 'canvas').turned(
		[1.6, 5.3, -1.4],
		[
			[0.04, 0],
			[0.28, 0.14],
			[0.34, 0.34],
			[0.24, 0.56],
			[0.04, 0.66]
		],
		14
	);
	for (let k = 0; k < 6; k++) {
		const a = ((k + 0.5) / 6) * TAU;
		c.of(0xffd9a0, 'glow').turned(
			[Math.cos(a) * 4.6, 4.9, Math.sin(a) * 4.6],
			[
				[0.02, 0],
				[0.16, 0.1],
				[0.02, 0.24]
			],
			8
		);
	}
	hoarding(c, [9.6, 9.6], 0x7a1f2b, 0xefe7d3, 5.6);
	return sign(c, 'Teufelsscheibe', 9.6, 0x5a1218);
}
/** The disc: narrow boards round and round, waxed for a hundred years, a painted star on it. */
function disc(): Clay {
	const c = new Clay();
	const { r, high } = DISC;
	const n = 48;
	const rings = [r, 2.2, 1.8, 1.4, 1, 0.6, 0.02];
	for (let k = 1; k < rings.length; k++) {
		const y = (by: number) => high - 0.035 * (by / r) ** 2;
		const [a, b] = [ringOf(rings[k - 1]!, y(rings[k - 1]!), n), ringOf(rings[k]!, y(rings[k]!), n)];
		for (let i = 0; i < n; i++) {
			const ray = (Math.floor(i / 3) + (k % 2)) % 2;
			const hue = k === 1 ? 0x7a1f2b : ray ? 0xc08a4c : 0xa87238;
			c.of(k === rings.length - 1 ? 0xe8c25a : hue, 'wood').quad(
				b[i]!,
				b[i + 1]!,
				a[i + 1]!,
				a[i]!
			);
		}
	}
	return c.of(0xc9a45a, 'metal').turned(
		[0, high - 0.16, 0],
		[
			[r + 0.01, 0],
			[r + 0.015, 0.06],
			[r, 0.13]
		],
		n
	);
}
export function devils({ yard, still, move }: RideKit, _: Riding): void {
	still(arena());
	move(yard.kind({ shape: disc(), until: 200 }), discAt);
}

function stage(): Clay {
	const c = new Clay();
	const y = SKIRT.floor;
	c.of(0xa59478, 'planks').turned(
		[0, 0, 0],
		[
			[9, 0],
			[9, y],
			[0.1, y + 0.004]
		],
		44,
		true
	);
	straight(c);
	// In the middle the band has its own little stage round the mast.
	c.of(0x2c4470, 'ornament').turned(
		[0, y, 0],
		[
			[2.3, 0],
			[2.3, 1.1],
			[2.2, 1.15],
			[0.1, 1.16]
		],
		20,
		true
	);
	railing(c, ringOf(2.2, y + 1.15, 16), 0xe8c25a, 0.8);
	c.of(0xe9dcc0).turned(
		[0, y, 0],
		[
			[0.34, 0],
			[0.3, 3],
			[0.42, 3.3],
			[0.24, 3.5],
			[0.22, 7.6]
		],
		14
	);
	for (let k = 0; k < 8; k++) {
		const a = (k / 8) * TAU;
		c.of(0xe8c25a, 'metal').tube(
			[
				[Math.cos(a) * 0.3, y + 5.2, Math.sin(a) * 0.3],
				[Math.cos(a) * 2.1, y + 4.1, Math.sin(a) * 2.1]
			],
			0.03,
			6
		);
		c.of(0xffd9a0, 'glow').turned(
			[Math.cos(a) * 2.1, y + 3.7, Math.sin(a) * 2.1],
			[
				[0.02, 0],
				[0.14, 0.12],
				[0.1, 0.34],
				[0.02, 0.4]
			],
			8
		);
	}
	roof(posts(c, 9.1, 4.5, 0x2c4470), 9.5, 4.5, 3.6, [0x2c4470, 0xefe7d3]);
	steps(c, [-2.6, 2.6], [9.6, 8.7], [0, y]);
	hoarding(c, [9.7, 9.7], 0x2c4470, 0xefe7d3, 5.6);
	garland(c, [-2.7, 3.9], [2.7, 3.9], 9.8, 2, 0.3);
	return sign(c, 'Reifrock', 9.7, 0x23365c);
}
/** The ring the carriages stand on, its ropes up to the mast, and its skirt of cloth. */
function hoop(): Clay {
	const c = new Clay();
	const { r } = SKIRT;
	c.of(0x9b7a50, 'planks');
	const [a, b] = [ringOf(r - 0.72, 0.02, 48), ringOf(r + 0.72, 0.02, 48)];
	for (let i = 0; i < 48; i++) c.leaf(b[i]!, b[i + 1]!, a[i + 1]!, a[i]!);
	c.of(0xe8c25a, 'metal')
		.tube(ringOf(r + 0.72, 0, 48), 0.05, 8)
		.tube(ringOf(r - 0.72, 0, 48), 0.05, 8);
	for (let i = 0; i < 48; i++) {
		const [p, q] = [b[i]!, b[i + 1]!];
		c.of(i % 2 ? 0x8c241d : 0xefe7d3, 'canvas').leaf([p[0], -0.3, p[2]], [q[0], -0.3, q[2]], q, p);
	}
	for (let i = 0; i < 16; i++) {
		const t = ((i + 0.5) / 16) * TAU;
		c.of(0xd9d4c6, 'metal').tube(
			[
				[Math.cos(t) * (r - 0.66), 0, Math.sin(t) * (r - 0.66)],
				[Math.cos(t) * 0.5, 5, Math.sin(t) * 0.5]
			],
			0.018,
			5
		);
	}
	return c;
}
/** A little carriage for four, two and two face to face, with a swan's sweep at both ends. */
function carriage(): Clay {
	const c = new Clay();
	const side: [number, number][] = [
		[-1.06, 0.1],
		[-1.16, 0.7],
		[-1.02, 1.08],
		[-0.86, 0.98],
		[-0.62, 0.66],
		[-0.4, 0.6],
		[-0.4, 0.1]
	];
	for (const s of [-1, 1]) {
		for (const e of [-1, 1]) {
			const line = side.map(([z, y]): V3 => [s * 0.6, y, z * e]);
			const low = (p: V3): V3 => [p[0], 0.1, p[2]];
			c.of(0xffffff, 'paint', true);
			for (let i = 1; i < line.length; i++)
				c.leaf(low(line[i - 1]!), low(line[i]!), line[i]!, line[i - 1]!);
			c.of(0xe8c25a, 'metal').tube(line.slice(0, 6), 0.026, 7);
		}
		// Outside there is a little gate, inside the wall goes through.
		if (s < 0)
			c.of(0xffffff, 'paint', true).leaf(
				[-0.6, 0.1, -0.4],
				[-0.6, 0.1, 0.4],
				[-0.6, 0.6, 0.4],
				[-0.6, 0.6, -0.4]
			);
		c.of(0xe8c25a, 'metal').tube(
			[
				[s * 0.6, 0.6, -0.4],
				[s * 0.6, 0.6, 0.4]
			],
			0.02,
			6
		);
	}
	for (const [z, e] of [
		[-1.08, -1],
		[1.08, 1]
	] as const) {
		c.of(0xffffff, 'paint', true).leaf(
			[-0.6, 0.1, z],
			[0.6, 0.1, z],
			[0.6, 1.04, z + e * 0.04],
			[-0.6, 1.04, z + e * 0.04]
		);
		c.of(0x7a1f2b, 'canvas').box([0, 0.72, z - e * 0.1], [1.1, 0.5, 0.08]);
	}
	const seats = [...new Set(BENCHES.map((b) => b[2]))];
	for (const z of seats) {
		c.of(0x7a1f2b, 'canvas').box([0, 0.45, z], [1.12, 0.1, 0.46]);
		c.of(0x8a5a34, 'wood').box([0, 0.24, z + Math.sign(z) * 0.06], [1.1, 0.32, 0.36]);
	}
	return c.of(0x9b7a50, 'planks').box([0, 0.055, 0], [1.2, 0.05, 2.1]);
}
export function skirt(kit: RideKit, _: Riding): void {
	const { yard, still, move } = kit;
	still(stage());
	band(kit);
	move(yard.kind({ shape: hoop(), until: 1e6 }), (time, m: Matrix4) => skirtAt(time, m));
	const one = yard.kind({ shape: carriage(), until: 200 });
	const hues = [0xb8322a, 0xe6dcc0, 0x2c5f94, 0xe6dcc0];
	for (let i = 0; i < SKIRT.cars; i++) move(one, carriageAt(i), new Color(hues[i % 4]));
}
