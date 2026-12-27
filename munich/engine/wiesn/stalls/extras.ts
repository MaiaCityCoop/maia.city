// Small things that make a lane full: a cluster of foil balloons on strings, a round bar table, a
// bin, lamps on posts, a board with the way to the tents.
import { Clay, type V3 } from '../look/clay';

const FOIL = [0xd8342c, 0xe9b02a, 0x2f74c0, 0xd86a9a, 0xdfe3e6, 0x3f9a58, 0x8a4fb0] as const;
/** Forty balloons, hearts and rounds, tied together over somebody's head. */
export function balloons(): Clay {
	const c = new Clay();
	const knot: V3 = [0, 1.35, 0];
	for (let k = 0; k < 38; k++) {
		// Points spread evenly over a ball, pulled up a little.
		const t = (k + 0.5) / 38;
		const [y, a] = [1 - 1.5 * t, k * 2.39996];
		const r = Math.sqrt(Math.max(1 - y * y, 0));
		const at: V3 = [Math.cos(a) * r * 0.85, 3.35 + y * 0.85, Math.sin(a) * r * 0.85];
		c.of(0xd8d4c8).tube([knot, [at[0] * 0.5, 2.4, at[2] * 0.5], at], 0.004, 3);
		c.of(FOIL[k % 7]!, 'metal');
		const s = 0.2 + (k % 3) * 0.02;
		if (k % 3)
			c.turned(
				[at[0], at[1] - s, at[2]],
				[
					[0.01, 0],
					[s * 0.72, s * 0.35],
					[s, s],
					[s * 0.72, s * 1.65],
					[0.01, s * 2]
				],
				9
			);
		else heart(c, at, s * 1.5, a);
	}
	return c;
}
/** A cushion in the shape of a heart, turned by `a`. */
function heart(c: Clay, [x, y, z]: V3, size: number, a: number): void {
	const [u, v] = [Math.cos(a), Math.sin(a)];
	const ring = Array.from({ length: 15 }, (_, i): [number, number] => {
		const t = (i / 14) * Math.PI * 2;
		const h = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
		return [(16 * Math.sin(t) ** 3 * size) / 17, (h * size) / 17];
	});
	for (const face of [-1, 1]) {
		const middle = c.corner(
			[x + v * 0.12 * face, y, z - u * 0.12 * face],
			[v * face, 0, -u * face],
			[0, 0]
		);
		const rim = ring.map(([p, q]) => {
			const l = Math.hypot(p, q) || 1;
			const n: V3 = [(u * p) / l + v * face * 0.5, q / l, (v * p) / l - u * face * 0.5];
			return c.corner([x + u * p, y + q, z + v * p], n, [p, q]);
		});
		for (let i = 1; i < rim.length; i++)
			c.index.push(...(face > 0 ? [middle, rim[i - 1]!, rim[i]!] : [middle, rim[i]!, rim[i - 1]!]));
	}
}

/** A lamp post with three warm globes and a ring of geraniums. */
export function lampPost(fine: boolean): Clay {
	const c = new Clay();
	c.of(0x22382c, 'metal').turned(
		[0, -0.2, 0],
		[
			[0.2, 0],
			[0.2, 0.7],
			[0.08, 0.95],
			[0.055, 4.4]
		],
		fine ? 10 : 5
	);
	for (let k = 0; k < 3; k++) {
		const a = (k / 3) * Math.PI * 2;
		const [x, z] = [Math.cos(a) * 0.5, Math.sin(a) * 0.5];
		c.of(0x22382c, 'metal').tube(
			[
				[0, 3.6, 0],
				[x * 0.7, 3.75, z * 0.7],
				[x, 3.98, z]
			],
			0.028,
			4
		);
		c.of(0xffc27a, 'glow').turned(
			[x, 3.95, z],
			[
				[0.03, 0],
				[0.16, 0.09],
				[0.19, 0.2],
				[0.13, 0.33],
				[0.01, 0.39]
			],
			fine ? 10 : 6
		);
	}
	c.of(0xffc27a, 'glow').turned(
		[0, 4.2, 0],
		[
			[0.03, 0],
			[0.16, 0.09],
			[0.19, 0.2],
			[0.13, 0.33],
			[0.01, 0.39]
		],
		fine ? 10 : 6
	);
	if (fine)
		c.of(0xc8281e, 'flowers').turned(
			[0, 2.5, 0],
			[
				[0.06, 0],
				[0.34, 0.12],
				[0.36, 0.34],
				[0.06, 0.46]
			],
			9
		);
	return c;
}

/** A big grey bin on wheels, as they stand between the booths. */
export function bin(): Clay {
	const c = new Clay();
	c.of(0x35404a, 'metal')
		.box([0, 0.55, 0], [0.62, 0.95, 0.7])
		.box([0, 1.06, 0.02], [0.68, 0.08, 0.78]);
	c.of(0x15181b).box([0, 0.05, -0.3], [0.7, 0.2, 0.1]);
	return c;
}

/** A sign with arrows on a post; what stands on it is only hinted. */
export function wayPost(): Clay {
	const c = new Clay();
	c.of(0xe8e4d8, 'metal').tube(
		[
			[0, -0.2, 0],
			[0, 3.1, 0]
		],
		0.05,
		6
	);
	[0, 1, 2, 3].forEach((k) => {
		const y = 2.9 - k * 0.3;
		const side = k % 2 ? 1 : -1;
		c.of(k % 2 ? 0x2566a8 : 0xf0ead8).plate(
			[
				[side * 0.06, y - 0.11],
				[side * 0.85, y - 0.11],
				[side * 1, y],
				[side * 0.85, y + 0.11],
				[side * 0.06, y + 0.11]
			],
			0.07,
			0.03
		);
	});
	return c;
}
