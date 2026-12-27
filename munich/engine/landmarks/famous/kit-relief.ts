// A carved band of fighting men and horses, half sunk in the wall: what the towers of the
// Propylaeen wear. No two stretches are alike; from the ground one reads a crowd, not a person.
import type { Clay, V3 } from '../kit/clay';
import { limb, lump } from '../kit/ornament';
import type { Skin } from '../kit/skins';
import { statue } from './kit-statue';

/** A steady number in 0..1 for the n-th choice at a place. */
const chance = (at: number, n: number): number => {
	const v = Math.sin(at * 12.9898 + n * 78.233) * 43758.5453;
	return v - Math.floor(v);
};

/** A horse from its tail to its ears, and its head: along, up and how thick, for one metre. */
const BODY = [
	[-0.5, 0.58, 0.04],
	[-0.45, 0.58, 0.13],
	[-0.33, 0.57, 0.175],
	[-0.08, 0.55, 0.125],
	[0.14, 0.55, 0.15],
	[0.32, 0.6, 0.16],
	[0.41, 0.74, 0.105],
	[0.48, 0.92, 0.07],
	[0.5, 1, 0.02]
] as const;
const HEAD = [
	[0.46, 0.99, 0.03],
	[0.54, 0.93, 0.062],
	[0.65, 0.81, 0.042],
	[0.71, 0.74, 0.03]
] as const;

/** A horse in relief, `h` metres to its ears, that rears towards `s`. */
function horse(c: Clay, [x, y, z]: V3, h: number, s: 1 | -1, rear: number, skin: Skin): void {
	const at = (a: number, b: number, d = 0): V3 => {
		// The whole body turns about its hind legs as it rises.
		const [p, q] = [a + 0.32, b - 0.5];
		const t = rear * 0.7;
		return [
			x + s * h * (p * Math.cos(t) - q * Math.sin(t) - 0.32),
			y + h * (p * Math.sin(t) + q * Math.cos(t) + 0.5),
			z + d * h
		];
	};
	const cut = ([a, b, r]: readonly [number, number, number], d = 0.05) =>
		[at(a, b, d), r * h] as const;
	trunk(
		c,
		BODY.map((k) => cut(k)),
		skin
	);
	trunk(
		c,
		HEAD.map((k) => cut(k, 0.08)),
		skin
	);
	const legs: [number, number, number][] = [
		[-0.4, -0.34, -0.42],
		[-0.32, -0.2, -0.3]
	];
	for (const [hip, knee, hoof] of legs) {
		const foot: V3 = [x + s * h * hoof, y, z + 0.03 * h];
		const mid: V3 = [x + s * h * (knee - 0.06), y + 0.26 * h, z + 0.06 * h];
		limb(c, at(hip + 0.02, 0.5, 0.07), mid, 0.075 * h, skin, 0.6, 5);
		limb(c, mid, foot, 0.042 * h, skin, 0.9, 5);
	}
	for (const [out, up] of [
		[0.5, 0.36],
		[0.42, 0.3]
	] as const) {
		limb(c, at(0.3, 0.5, 0.06), at(out, up, 0.08), 0.06 * h, skin, 0.65, 5);
		limb(c, at(out, up, 0.08), at(out - 0.1, up - 0.22, 0.05), 0.038 * h, skin, 0.9, 5);
	}
	limb(c, at(-0.46, 0.6, 0.04), at(-0.62, 0.34, 0.03), 0.045 * h, skin, 0.7, 5);
}

/** The half of a round body one sees in a relief, from cut to cut with its thickness there: back,
 * belly, chest and neck of a horse in one piece. */
function trunk(c: Clay, cuts: readonly (readonly [V3, number])[], skin: Skin): void {
	const n = 5;
	const out = (k: number, i: number): V3 => {
		const [p] = cuts[Math.max(k - 1, 0)]!;
		const [q] = cuts[Math.min(k + 1, cuts.length - 1)]!;
		const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
		const [l, a] = [Math.hypot(dx, dy) || 1, (i / n) * Math.PI];
		return [(-dy / l) * Math.cos(a), (dx / l) * Math.cos(a), Math.sin(a)];
	};
	const spot = (k: number, i: number): V3 => {
		const [[x, y, z], r] = cuts[k]!;
		const [u, v, w] = out(k, i);
		return [x + u * r, y + v * r, z + w * r];
	};
	for (let k = 0; k + 1 < cuts.length; k++)
		for (let i = 0; i < n; i++) {
			const ring: [number, number][] = [
				[k, i + 1],
				[k + 1, i + 1],
				[k + 1, i],
				[k, i]
			];
			c.flat(
				ring.map(([a, b]) => spot(a, b)),
				skin,
				{ normals: ring.map(([a, b]) => out(a, b)) }
			);
		}
}

/** A round shield, bulging towards the street. */
function shield(c: Clay, [x, y, z]: V3, r: number, skin: Skin): void {
	const n = 10;
	const at = (i: number, q: number, d: number): V3 => {
		const a = (i / n) * Math.PI * 2;
		return [x + Math.cos(a) * r * q, y + Math.sin(a) * r * q, z + d];
	};
	for (let i = 0; i < n; i++) {
		c.flat([at(i, 1, -0.05), at(i + 1, 1, -0.05), at(i + 1, 0.94, 0.06), at(i, 0.94, 0.06)], skin);
		c.flat([at(i, 0.94, 0.06), at(i + 1, 0.94, 0.06), [x, y, z + 0.14]], skin);
	}
}

/** The band from x0 to x1, its ground at y and `h` high, on a wall at z. */
export function battle(
	c: Clay,
	[x0, x1]: readonly [number, number],
	y: number,
	h: number,
	z: number,
	skin: Skin
): void {
	if (!c.detail) return;
	const seed = c.place([x0, y, z])[0] + c.place([x0, y, z])[2];
	let x = x0 + 0.45;
	for (let k = 0; x < x1 - 0.4; k++) {
		const v = (n: number) => chance(seed + k, n);
		const s = v(1) < 0.5 ? 1 : -1;
		if (v(2) < 0.3 && x < x1 - 2.4 && x > x0 + 0.6) {
			const at = x + 0.75;
			horse(c, [at, y, z], h * 0.78, s, v(3) * 0.75, skin);
			// The rider sits where the back is, one arm up with a blade.
			const seat = y + h * 0.42;
			statue(c, [at - s * 0.1, seat, z + 0.1], h * 0.52, skin, { relief: true, arms: 1, lean: s });
			limb(
				c,
				[at + s * 0.1, seat + h * 0.4, z + 0.25],
				[at + s * 0.7, seat + h * 0.56, z + 0.2],
				0.045,
				skin,
				0.5
			);
			x += 1.75;
			continue;
		}
		const tall = h * (0.74 + 0.16 * v(4));
		const lean = (v(5) - 0.5) * 0.35;
		c.at(x, y, z, 0, () => {
			c.at(0, 0, 0, lean * 0.6, () =>
				statue(c, [0, 0, 0], tall, skin, {
					relief: true,
					lean: s,
					arms: v(6) < 0.3 ? 2 : v(6) < 0.7 ? 1 : 0,
					stout: 1.05 + v(7) * 0.35
				})
			);
			if (v(8) < 0.38) shield(c, [s * 0.22, tall * 0.55, 0.3], 0.34, skin);
			// Somebody has fallen between the others.
			if (v(9) < 0.24) lump(c, [s * 0.5, 0.18, 0.16], [0.6, 0.2, 0.2], skin, 7);
		});
		x += 0.58 + 0.3 * v(10);
	}
}
