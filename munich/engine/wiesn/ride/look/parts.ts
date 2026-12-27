// What every ride has near its guests: steps, railings, decks of boards, rings of lamps, rails.
import type { Clay, V3 } from '../../look/clay';
import { ribbon } from '../../look/dress';
import type { Rails, Spot } from '../rails';

export const TURN = Math.PI * 2;
export const ringOf = (r: number, y: number, n = 32, from = 0, to = TURN): V3[] =>
	Array.from({ length: n + 1 }, (_, i): V3 => {
		const a = from + ((to - from) * i) / n;
		return [Math.cos(a) * r, y, Math.sin(a) * r];
	});

/** Steps between two heights along z, `x0` to `x1` wide, with cheeks at both ends. */
export function steps(
	c: Clay,
	[x0, x1]: readonly [number, number],
	[z0, z1]: readonly [number, number],
	[y0, y1]: readonly [number, number],
	hue = 0x9b8d74
): Clay {
	const n = Math.max(Math.round(Math.abs(y1 - y0) / 0.17), 1);
	for (let i = 0; i < n; i++) {
		const y = y0 + ((i + 1) / n) * (y1 - y0) * (y1 > y0 ? 1 : 1);
		const z = z0 + ((i + 0.5) / n) * (z1 - z0);
		const high = Math.max(y, y0 + (i / n) * (y1 - y0), 0.05);
		const deep = Math.abs(z1 - z0) / n;
		c.of(hue, 'planks').box([(x0 + x1) / 2, high / 2, z], [Math.abs(x1 - x0), high, deep + 0.03]);
	}
	return c;
}
/** A railing along a line on a floor: posts, a rail for the hand and one for the knee. */
export function railing(c: Clay, line: readonly V3[], hue: number, high = 1.05): Clay {
	c.of(hue, 'metal');
	const up = (h: number) => line.map(([x, y, z]): V3 => [x, y + h, z]);
	c.tube(up(high), 0.027, 6).tube(up(high * 0.52), 0.018, 5);
	for (let i = 0; i < line.length; i++) {
		const p = line[i]!;
		c.tube([p, [p[0], p[1] + high, p[2]]], 0.022, 5);
		const q = line[i + 1];
		if (!q) continue;
		const n = Math.floor(Math.hypot(q[0] - p[0], q[2] - p[2]) / 1.6);
		for (let k = 1; k <= n; k++) {
			const at = p.map((v, d) => v + ((q[d]! - v) * k) / (n + 1)) as unknown as V3;
			c.tube([at, [at[0], at[1] + high, at[2]]], 0.018, 4);
		}
	}
	return c;
}
/** A lattice girder between two places: two chords and a zigzag. */
export function girder(c: Clay, a: V3, b: V3, high: number, hue: number, r = 0.05): Clay {
	c.of(hue, 'metal');
	const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
	const n = Math.max(Math.round(long / high / 1.1), 2);
	const at = (t: number, h: number): V3 => [
		a[0] + (b[0] - a[0]) * t,
		a[1] + (b[1] - a[1]) * t + h,
		a[2] + (b[2] - a[2]) * t
	];
	c.tube([at(0, 0), at(1, 0)], r, 5).tube([at(0, high), at(1, high)], r, 5);
	const zig = Array.from({ length: n + 1 }, (_, i) => at(i / n, i % 2 ? high : 0));
	return c.tube(zig, r * 0.6, 4);
}
/** Bulbs all along a ring. */
export const lampRing = (c: Clay, r: number, y: number, hue = 0xffc46a, high = 0.24): Clay =>
	ribbon(c.of(hue, 'bulbs'), ringOf(r, y), [0, high, 0]);

/** A place beside the rails: `s` metres to the left and `u` over them. */
export const beside = ({ p, side, up }: Spot, s: number, u: number): V3 => [
	p.x + side.x * s + up.x * u,
	p.y + side.y * s + up.y * u,
	p.z + side.z * s + up.z * u
];
/** Two rails, the thick tube under them and what ties the three together. */
export function track(
	c: Clay,
	rails: Rails,
	hue: number,
	tie: number,
	every: number,
	/** How far under the rails the thick tube lies, and how thick it is. */
	[deep, thick]: readonly [number, number] = [0.52, 0.17]
): Clay {
	const ring = [...rails.spots.filter((_, i) => i % every === 0), rails.spots[0]!];
	const line = (s: number, u: number) => ring.map((q) => beside(q, s, u));
	const fine = every < 3;
	c.of(hue, 'metal').tube(line(0, -deep), fine ? thick : 0.34, fine ? 7 : 3);
	for (const s of [-0.45, 0.45]) c.tube(line(s, 0), fine ? 0.06 : 0.15, fine ? 6 : 3);
	if (!fine) return c;
	c.of(tie, 'metal');
	ring.forEach((q) => {
		const mid = beside(q, 0, 0.6 * thick - deep);
		c.tube([beside(q, -0.45, -0.03), mid, beside(q, 0.45, -0.03)], 0.035, 4);
	});
	return c;
}
/** Posts from the rails to the ground, wherever no other rail is in their way: a car with its
 * guests needs a metre and a half to every side. */
export function pillars(
	c: Clay,
	rails: Rails,
	hue: number,
	every: number,
	low = 2.4,
	/** Where people walk, and nothing may stand. */
	walked: (x: number, z: number) => boolean = () => false
): Clay {
	const { spots, step } = rails;
	const apart = Math.round(8 / step);
	const near = (x: number, z: number, below: number, i: number) =>
		spots.some((q, k) => {
			const far = Math.min(Math.abs(k - i), spots.length - Math.abs(k - i));
			return far > apart && q.p.y < below - 0.2 && Math.hypot(q.p.x - x, q.p.z - z) < 1.75;
		});
	c.of(hue, 'metal');
	for (let i = 0; i < spots.length; i += every) {
		const { p, up } = spots[i]!;
		if (p.y < low || up.y < 0.35) continue;
		const from: V3 = [p.x - up.x * 0.6, p.y - up.y * 0.6, p.z - up.z * 0.6];
		if (near(from[0], from[2], p.y, i) || walked(from[0], from[2])) continue;
		const thick = p.y > 12 ? 0.2 : 0.14;
		c.of(hue, 'metal').tube([[from[0], -0.2, from[2]], from], thick, 7);
		c.of(0x8a8a86, 'rust').box([from[0], 0.08, from[2]], [0.8, 0.3, 0.8]);
		if (p.y < 9) continue;
		for (const s of [-1, 1]) {
			const { side } = spots[i]!;
			const foot: V3 = [from[0] + side.x * s * 2.6, -0.2, from[2] + side.z * s * 2.6];
			if (near(foot[0], foot[2], p.y, i) || near((foot[0] + from[0]) / 2, foot[2], p.y, i))
				continue;
			if (walked(foot[0], foot[2])) continue;
			c.of(hue, 'metal').tube([foot, [from[0], p.y * 0.82, from[2]]], 0.09, 5);
		}
	}
	return c;
}
/** A car's seat: a shell with a rest for the head, its cushion's middle at `at`. */
export function shell(c: Clay, [x, y, z]: V3, wide: number, hue: number, head = true): Clay {
	c.of(hue, 'paint');
	c.box([x, y - 0.07, z + 0.02], [wide, 0.12, 0.46]);
	c.box([x, y + 0.02, z + 0.24], [wide * 0.94, 0.07, 0.07]);
	c.box([x, y + 0.3, z - 0.24], [wide, 0.62, 0.09]);
	for (const s of [-1, 1]) c.box([x + s * wide * 0.47, y + 0.24, z - 0.17], [0.05, 0.5, 0.16]);
	return head ? c.box([x, y + 0.72, z - 0.25], [wide * 0.62, 0.26, 0.09]) : c;
}

/** Panels round a ride like those of `hoarding`, open at the front wherever people really go in. */
export function yardWall(
	c: Clay,
	[w, d]: readonly [number, number],
	[from, to]: readonly [number, number],
	wall: number,
	trim: number
): Clay {
	const run = (x0: number, z0: number, x1: number, z1: number) => {
		const long = Math.hypot(x1 - x0, z1 - z0);
		if (long < 0.3) return;
		const n = Math.max(Math.round(long / 2.4), 1);
		const turn = Math.atan2(-(z1 - z0), x1 - x0);
		for (let i = 0; i < n; i++) {
			const t = (i + 0.5) / n;
			const at: V3 = [x0 + (x1 - x0) * t, 0.55, z0 + (z1 - z0) * t];
			c.of(i % 2 ? wall : trim).box(at, [long / n - 0.1, 0.9, 0.06], turn);
			c.of(0xd9d4c6, 'metal').box([at[0], 1.06, at[2]], [long / n, 0.06, 0.1], turn);
		}
	};
	run(-w, d, from, d);
	run(to, d, w, d);
	run(w, d, w, -d);
	run(w, -d, -w, -d);
	run(-w, -d, -w, d);
	return c;
}
/** Where tickets are sold: a cabin with a lit window to the street, a counter, a striped awning. */
export function till(c: Clay, [x, y, z]: V3, wall: number, trim: number): Clay {
	const [w, d, h] = [0.85, 0.65, 2.35];
	c.of(wall).box([x, y + 0.5, z], [w * 2, 1, d * 2]);
	for (const s of [-1, 1]) {
		c.box([x + s * (w - 0.06), y + h / 2, z], [0.12, h, d * 2]);
		c.of(trim, 'metal').tube(
			[
				[x + s * w, y, z + d],
				[x + s * w, y + h, z + d]
			],
			0.045,
			6
		);
		c.of(wall);
	}
	c.box([x, y + h - 0.16, z], [w * 2, 0.34, d * 2]).box(
		[x, y + h / 2, z - d + 0.05],
		[w * 2, h, 0.1]
	);
	c.of(0xffd9a0, 'indoors').box([x, y + 1.5, z - d + 0.12], [w * 2 - 0.3, 0.95, 0.04]);
	c.of(trim, 'planks').box([x, y + 1.02, z + d + 0.06], [w * 2 + 0.1, 0.05, 0.36]);
	c.of(0xffe2b0, 'glow').box([x, y + h - 0.4, z + 0.1], [0.5, 0.05, 0.12]);
	for (let k = 0; k < 6; k++) {
		const [a, b] = [
			x - w - 0.1 + ((2 * w + 0.2) * k) / 6,
			x - w - 0.1 + ((2 * w + 0.2) * (k + 1)) / 6
		];
		const [top, low] = [y + h + 0.05, y + h - 0.28];
		c.of(k % 2 ? trim : wall, 'canvas').leaf(
			[a, low, z + d + 0.62],
			[b, low, z + d + 0.62],
			[b, top, z + d - 0.05],
			[a, top, z + d - 0.05]
		);
	}
	return c.of(wall).box([x, y + h + 0.06, z], [w * 2 + 0.2, 0.1, d * 2 + 0.1]);
}
/** A round deck is laid with straight boards like any other: its picture goes by where it lies. */
export function straight(c: Clay): Clay {
	for (let i = 0; i < c.corners; i++)
		if (c.n[i * 3 + 1]! > 0.9) c.uv.splice(i * 2, 2, c.p[i * 3]!, c.p[i * 3 + 2]!);
	return c;
}
