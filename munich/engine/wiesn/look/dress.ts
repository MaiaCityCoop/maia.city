// What a fair hangs on everything: rows of bulbs, garlands of fir with bows, flags, lanterns,
// boxes of geraniums. Drawn on a plane that looks along +z, or free in the air.
import type { Clay, V2, V3 } from './clay';

/** A band along a line on a wall, `wide` metres, its uv running along it from its lower edge. */
export function band(c: Clay, line: readonly V2[], z: number, wide: number, back = 0): Clay {
	let gone = 0;
	for (let i = 1; i < line.length; i++) {
		const [[x0, y0], [x1, y1]] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(x1 - x0, y1 - y0) || 1;
		const [nx, ny] = [(-(y1 - y0) / long) * wide * 0.5, ((x1 - x0) / long) * wide * 0.5];
		c.pane(
			[x0 - nx, y0 - ny, z],
			[x1 - nx, y1 - ny, z],
			[x1 + nx, y1 + ny, z],
			[x0 + nx, y0 + ny, z],
			[gone, 0],
			[long, wide]
		);
		if (back > 0) {
			c.quad(
				[x0 + nx, y0 + ny, z],
				[x1 + nx, y1 + ny, z],
				[x1 + nx, y1 + ny, z - back],
				[x0 + nx, y0 + ny, z - back]
			);
			c.quad(
				[x1 - nx, y1 - ny, z],
				[x0 - nx, y0 - ny, z],
				[x0 - nx, y0 - ny, z - back],
				[x1 - nx, y1 - ny, z - back]
			);
		}
		gone += long;
	}
	return c;
}
/** The same line with a frame under the bulbs, so that they stand on something. */
export function lampBand(
	c: Clay,
	line: readonly V2[],
	z: number,
	frame: number,
	lamps = 0x000000
): Clay {
	band(c.of(frame), line, z, 0.34, 0.12);
	return band(c.of(lamps, 'bulbs'), line, z + 0.015, 0.22);
}
/** An arc from one point to another, `rise` metres high in its middle. */
export const arc = ([x0, y0]: V2, [x1, y1]: V2, rise: number, n = 8): V2[] =>
	Array.from({ length: n + 1 }, (_, i) => {
		const t = i / n;
		return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + rise * 4 * t * (1 - t)];
	});

/** Fir hung in bows between nails, with bunches of flowers where it is tied up. */
export function garland(
	c: Clay,
	from: V2,
	to: V2,
	z: number,
	bows: number,
	sag = 0.45,
	r = 0.15
): Clay {
	for (let k = 0; k < bows; k++) {
		const at = (t: number): V2 => [
			from[0] + (to[0] - from[0]) * t,
			from[1] + (to[1] - from[1]) * t
		];
		const line = arc(at(k / bows), at((k + 1) / bows), -sag, 6).map(([x, y]): V3 => [x, y, z]);
		c.of(0x2f4a22, 'green').tube(line, [r * 0.7, r, r * 1.1, r * 1.15, r * 1.1, r, r * 0.7], 6);
	}
	for (let k = 0; k <= bows; k++) {
		const t = k / bows;
		const [x, y] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
		c.of(k % 2 ? 0xd8412f : 0xf0ead8, 'flowers').turned(
			[x, y - r * 1.5, z],
			[
				[0.02, 0],
				[r * 1.5, r * 0.8],
				[r * 1.5, r * 1.7],
				[0.02, r * 2.6]
			],
			6
		);
	}
	return c;
}

/** A long box of geraniums that hang over its edge. */
export function flowerBox(
	c: Clay,
	x0: number,
	x1: number,
	y: number,
	z: number,
	hue = 0xc8281e
): Clay {
	const [mid, long] = [(x0 + x1) / 2, x1 - x0];
	c.of(0x5a3a20, 'planks').box([mid, y - 0.12, z], [long, 0.24, 0.26]);
	const n = Math.max(Math.round(long / 0.55), 2);
	const point = (i: number, up: number, out: number): V3 => {
		const wave = Math.sin(i * 2.7 + x0) * 0.07;
		return [x0 + (long * i) / n, y + up + wave, z + out + wave];
	};
	c.of(hue, 'flowers');
	for (let i = 0; i < n; i++) {
		const [a, b] = [i, i + 1];
		c.quad(point(a, -0.36, 0.24), point(b, -0.36, 0.24), point(b, 0.05, 0.3), point(a, 0.05, 0.3));
		c.quad(point(a, 0.05, 0.3), point(b, 0.05, 0.3), point(b, 0.32, 0.02), point(a, 0.32, 0.02));
		c.quad(
			point(b, 0.05, -0.16),
			point(a, 0.05, -0.16),
			point(a, 0.32, 0.02),
			point(b, 0.32, 0.02)
		);
	}
	return c;
}

/** Geraniums for whoever stands right before them: leaves and blossoms as single small cards. */
export function geraniums(c: Clay, x0: number, x1: number, y: number, z: number, n: number): Clay {
	const luck = (i: number, k: number) =>
		Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
	c.of(0x24421c, 'green').box([(x0 + x1) / 2, y + 0.05, z], [x1 - x0, 0.3, 0.17]);
	for (let i = 0; i < n; i++) {
		// Somewhere on a long mound that hangs over the box on both sides, facing away from its middle.
		const round = (luck(i, 1) - 0.5) * 3.9;
		const high = 0.6 + 0.4 * Math.sin(i * 0.9 + x0 * 3);
		const out = 0.1 + 0.05 * luck(i, 2);
		const at: V3 = [
			x0 + (x1 - x0) * luck(i, 3),
			y + 0.04 + Math.cos(round) * 0.2 * high,
			z + Math.sin(round) * out
		];
		const bloom = luck(i, 4) < 0.6;
		const half = bloom ? 0.022 + 0.012 * luck(i, 5) : 0.028 + 0.018 * luck(i, 5);
		const turn = luck(i, 6) * 3.14;
		const [u, v] = [Math.cos(turn) * half, Math.sin(turn) * half];
		// None lies quite flat: each is turned a little its own way.
		const face = round * 0.6 + (luck(i, 7) - 0.5) * 2.4;
		const [lean, up] = [Math.cos(face), Math.sin(face)];
		const corner = (p: number, q: number): V3 => [at[0] + p, at[1] - q * up, at[2] + q * lean];
		const red = [0xc8281e, 0xd93a2c, 0xb01c22, 0xe2606a][Math.floor(luck(i, 8) * 4)]!;
		c.of(bloom ? red : luck(i, 9) < 0.5 ? 0x3f6d2a : 0x2c5222);
		c.quad(corner(u, v), corner(-v, u), corner(-u, -v), corner(v, -u));
	}
	return c;
}

/** A pole with a long banner in white and blue lozenges, blown a little to one side. */
export function banner(c: Clay, at: V3, high: number, long: number, plain?: number): Clay {
	const [x, y, z] = at;
	c.of(0xe8e4d8, 'metal').tube(
		[
			[x, y, z],
			[x, y + high, z]
		],
		[0.07, 0.045],
		6
	);
	c.of(0xc9a23a, 'metal').turned(
		[x, y + high, z],
		[
			[0.01, 0],
			[0.11, 0.1],
			[0.01, 0.24]
		],
		6
	);
	if (plain === undefined) c.of(0xffffff, 'lozenge');
	else c.of(plain, 'canvas');
	const n = 6;
	const edge = (i: number, out: number): V3 => {
		const t = i / n;
		const blow = Math.sin(t * 3.6 + x) * 0.16 * t;
		return [x + 0.08 + out, y + high - 0.12 - long * t, z + blow + out * 0.12 * Math.sin(t * 5)];
	};
	for (let i = 0; i < n; i++) c.quad(edge(i + 1, 0), edge(i + 1, 0.95), edge(i, 0.95), edge(i, 0));
	return c;
}
/** A small flag that flies from a pole on a roof. */
export function pennant(c: Clay, [x, y, z]: V3, high: number, size: number, hue: number): Clay {
	c.of(0xd9d4c6, 'metal').tube(
		[
			[x, y, z],
			[x, y + high, z]
		],
		[0.06, 0.03],
		5
	);
	c.of(hue, hue === 0xffffff ? 'lozenge' : 'canvas');
	const at = (t: number, up: number): V3 => [
		x + t * size,
		y + high - up * (1 - t * 0.25) - 0.1 * Math.sin(t * 5),
		z + 0.22 * Math.sin(t * 4.2 + x) * t
	];
	for (let i = 0; i < 4; i++) {
		const [s, t] = [i / 4, (i + 1) / 4];
		c.quad(at(s, size * 0.6), at(t, size * 0.6), at(t, 0), at(s, 0));
	}
	return c;
}
/** An iron lantern with warm glass, hung by its top. */
export function lantern(c: Clay, [x, y, z]: V3, size = 1): Clay {
	const s = size;
	c.of(0xffb765, 'glow').turned(
		[x, y - 0.55 * s, z],
		[
			[0.11 * s, 0],
			[0.16 * s, 0.4 * s]
		],
		6
	);
	c.of(0x1d1c1a, 'metal').turned(
		[x, y - 0.17 * s, z],
		[
			[0.21 * s, 0],
			[0.05 * s, 0.14 * s],
			[0.02 * s, 0.17 * s]
		],
		6
	);
	return c.turned(
		[x, y - 0.6 * s, z],
		[
			[0.02, 0],
			[0.13 * s, 0.05 * s]
		],
		6
	);
}

/** A band of bulbs along any line in space, `over` being how it lies across that line. */
export function ribbon(c: Clay, path: readonly V3[], over: V3, back = true): Clay {
	const move = (p: V3, s: number): V3 => [
		p[0] + over[0] * s,
		p[1] + over[1] * s,
		p[2] + over[2] * s
	];
	let gone = 0;
	for (let i = 1; i < path.length; i++) {
		const [p, q] = [path[i - 1]!, path[i]!];
		const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
		const four = [move(p, -0.5), move(q, -0.5), move(q, 0.5), move(p, 0.5)] as const;
		c.pane(...four, [gone, 0], [long, 0.22]);
		if (back) c.pane(four[1], four[0], four[3], four[2], [gone + long, 0], [-long, 0.22]);
		gone += long;
	}
	return c;
}
