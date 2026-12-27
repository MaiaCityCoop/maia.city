// What every ride is made with: the matrices of its moving parts, the board with its name, people
// strapped into seats, a fence round it.
import type { Color, Matrix4 } from 'three';
import type { Clay, V3 } from '../look/clay';
import { lampBand } from '../look/dress';
import { signOf } from '../look/signs';
import type { Yard } from '../look/yard';

/** A moving part: where it is `time` seconds after the start; `on` false while the ride rests. */
export type Mover = { item: number; at: (time: number, into: Matrix4) => Matrix4 };
export type RideKit = {
	yard: Yard;
	/** Puts up something that never moves: its shape is told in the ride's own frame. */
	still: (near: Clay, far?: Clay, until?: number) => void;
	/** Something that moves; `at` gives its place in the ride's own frame. */
	move: (kind: number, at: Mover['at'], tint?: Color) => void;
};

/** The name over the entrance, with bulbs all round. */
export function rideSign(
	c: Clay,
	name: string,
	[x, y, z]: V3,
	wide: number,
	ground: number,
	trim: number
) {
	const high = wide / 6.4;
	const { at, size } = signOf(name);
	const [w, h] = [wide / 2, high / 2];
	c.of(ground).box([x, y, z - 0.12], [wide + 0.6, high + 0.6, 0.2]);
	c.of(ground, 'sign').pane(
		[x - w, y - h, z],
		[x + w, y - h, z],
		[x + w, y + h, z],
		[x - w, y + h, z],
		[at[0] + size[0] * 0.18, at[1]],
		[size[0] * 0.64, size[1]]
	);
	const [u, v] = [w + 0.22, h + 0.22];
	lampBand(
		c,
		[
			[x - u, y - v],
			[x + u, y - v],
			[x + u, y + v],
			[x - u, y + v],
			[x - u, y - v]
		],
		z + 0.12,
		trim
	);
}

const SHIRTS = [0xb03a2e, 0x2c4c74, 0xe9e4d8, 0x3d5a3a, 0x1d2026, 0xc98f2a, 0x7a4a62] as const;
/** Somebody in a seat, seen from the ground: legs, trunk, head, hands on the bar. */
export function rider(c: Clay, [x, y, z]: V3, seed: number, arms = false): Clay {
	const luck = Math.abs(Math.sin(seed * 12.9898 + 4.1) * 43758.5453) % 1;
	const shirt = SHIRTS[Math.floor(luck * SHIRTS.length)]!;
	c.of(shirt).turned(
		[x, y, z],
		[
			[0.05, 0],
			[0.17, 0.05],
			[0.19, 0.38],
			[0.08, 0.52]
		],
		6
	);
	c.of(luck < 0.5 ? 0x4a3524 : 0x26304a).box([x, y + 0.08, z + 0.24], [0.34, 0.15, 0.44]);
	c.box([x, y - 0.18, z + 0.42], [0.3, 0.42, 0.13]);
	c.of(0xd9a585).turned(
		[x, y + 0.5, z + 0.02],
		[
			[0.05, 0],
			[0.1, 0.1],
			[0.08, 0.24]
		],
		6
	);
	c.of(luck < 0.35 ? 0xb8904a : luck < 0.7 ? 0x3a2417 : 0x15110f).turned(
		[x, y + 0.63, z - 0.02],
		[
			[0.112, 0],
			[0.1, 0.1],
			[0.02, 0.15]
		],
		6
	);
	c.of(shirt);
	for (const s of [-1, 1])
		c.tube(
			[
				[x + s * 0.18, y + 0.42, z],
				[x + s * 0.24, y + (arms ? 0.75 : 0.25), z + 0.12],
				[x + s * 0.2, y + (arms ? 1.02 : 0.24), z + 0.3]
			],
			0.045,
			4
		);
	return c;
}

/** Hoarding round a ride: painted panels between posts, open where people go in. */
export function hoarding(
	c: Clay,
	half: readonly [number, number],
	wall: number,
	trim: number,
	gap = 5
): Clay {
	const [w, d] = half;
	const run = (x0: number, z0: number, x1: number, z1: number) => {
		const long = Math.hypot(x1 - x0, z1 - z0);
		const n = Math.max(Math.round(long / 2.4), 1);
		const turn = Math.atan2(-(z1 - z0), x1 - x0);
		for (let i = 0; i < n; i++) {
			const t = (i + 0.5) / n;
			const at: V3 = [x0 + (x1 - x0) * t, 0.55, z0 + (z1 - z0) * t];
			c.of(i % 2 ? wall : trim).box(at, [long / n - 0.1, 0.9, 0.06], turn);
			c.of(0xd9d4c6, 'metal').box([at[0], 1.06, at[2]], [long / n, 0.06, 0.1], turn);
		}
	};
	run(-w, d, -gap / 2, d);
	run(gap / 2, d, w, d);
	run(w, d, w, -d);
	run(w, -d, -w, -d);
	run(-w, -d, -w, d);
	return c;
}
