// What hangs under the ceiling: lamps of each hall's own kind, wreaths with ribbons, hops, stars,
// strings of bulbs along the ribs, garlands of fir or hops from column to column.
import { ceilingAt, hullAt } from '../hull';
import { type Hall, type Hung, luck } from '../plan';
import { Loam, type V3 } from './clay';
import { bare, slope } from './frame';
import { type Green, garland, hanging, hopRing } from './green';
import { at, type Stock } from './stock';

const greenOf = ({ look }: Hall): Green => (look.drape === 'hops' ? 'hops' : 'fir');
/** Ribbons in the hall's own two colours. */
const ribbonsOf = ({ look }: Hall): readonly [number, number] =>
	look.kind === 'hops' ? [0xe8b81e, 0x17181a] : [look.paint, 0xf2ecd8];

export function bulb(c: Loam, p: V3, r = 0.03, hue = 0xffffff): void {
	c.of(hue, 'bulbs').turned(
		[p[0], p[1] - r, p[2]],
		[
			[0.001, 0],
			[r, r],
			[r * 0.5, r * 2.1]
		],
		6
	);
}
/** A thin wire from a lamp up to the frame. */
const wire = (c: Loam, from: V3, to: V3, r = 0.008) =>
	c.of(0x25231f, 'steel').tube([from, to], r, 3);

function ring(c: Loam, r: number, y: number, thick: number, hue: number, sides = 24): void {
	const line = Array.from({ length: sides + 1 }, (_, i): V3 => {
		const a = (i / sides) * Math.PI * 2;
		return [Math.cos(a) * r, y, Math.sin(a) * r];
	});
	c.of(hue, 'timber').tube(line, thick, 5);
}

/** A ring of fir under which ribbons fall, gathered at a point above: bulbs all round it. */
function maypole(h: Hall, r: number, up: number, fine: 0 | 1 | 2): Loam {
	const c = new Loam();
	const [first, second] = ribbonsOf(h);
	const round = Array.from({ length: 19 }, (_, i): V3 => {
		const a = (i / 18) * Math.PI * 2;
		return [Math.cos(a) * r, 0, Math.sin(a) * r];
	});
	garland(c, greenOf(h), round, 0.16, fine);
	const n = 16;
	for (let k = 0; k < n; k++) {
		const a = (k / n) * Math.PI * 2;
		const [x, z] = [Math.cos(a), Math.sin(a)];
		c.of(k % 2 ? first : second, 'ribbon');
		const w = 0.055;
		const strip = (p: V3, q: V3, s: number, v0: number, v1: number) => {
			const [ox, oz] = [-z * w, x * w];
			c.pane(
				...([
					[p[0] - ox, p[1], p[2] - oz],
					[p[0] + ox, p[1], p[2] + oz],
					[q[0] + ox * s, q[1], q[2] + oz * s],
					[q[0] - ox * s, q[1], q[2] - oz * s]
				] as const),
				[0, v0],
				[0.1, v1 - v0]
			);
		};
		// Up to the point in a curve like a tent's, and down below the ring.
		const line = [0, 0.33, 0.66, 1].map((t): V3 => {
			const by = r * (1 - t) ** 1.7;
			return [x * by, 0.1 + up * t, z * by];
		});
		for (let i = 1; i < line.length; i++) strip(line[i - 1]!, line[i]!, 1 - i * 0.22, 0, 0);
		if (k % 2 === 0) {
			const long = r * (0.75 + 0.35 * luck(k, 2));
			strip([x * r * 1.05, -long, z * r * 1.05], [x * r * 1.06, 0.12, z * r * 1.06], 1, long, 0);
		} else {
			wire(c, [x * r, -0.1, z * r], [x * r, -0.24, z * r]);
			c.of(0xfff2d8, 'lamp').turned(
				[x * r, -0.44, z * r],
				[
					[0.02, 0],
					[0.1, 0.1],
					[0.05, 0.2]
				],
				fine ? 10 : 6
			);
		}
	}
	return c;
}

/** The wheel of a cart with lamps on its rim, hung by four chains. */
function wheel(h: Hall, fine: boolean): Loam {
	const c = new Loam();
	const r = 0.95;
	ring(c, r, 0, 0.06, h.look.wood, fine ? 28 : 14);
	ring(c, r * 0.2, 0, 0.08, h.look.wood, 8);
	for (let k = 0; k < 8; k++) {
		const a = (k / 8) * Math.PI * 2;
		const [x, z] = [Math.cos(a), Math.sin(a)];
		c.of(h.look.wood, 'timber').beam([x * r * 0.2, 0, z * r * 0.2], [x * r, 0, z * r], 0.05, 0.05);
		c.of(0x2a2520, 'steel').turned(
			[x * r, 0.04, z * r],
			[
				[0.05, 0],
				[0.06, 0.03],
				[0.02, 0.05]
			],
			6
		);
		c.of(0xffe9c4, 'lamp').turned(
			[x * r, 0.08, z * r],
			[
				[0.035, 0],
				[0.07, 0.08],
				[0.035, 0.2],
				[0.01, 0.24]
			],
			fine ? 10 : 6
		);
		if (k % 2 === 0) wire(c, [x * r, 0.05, z * r], [0, 1.3, 0], 0.012);
	}
	const round = Array.from({ length: 13 }, (_, i): V3 => {
		const a = (i / 12) * Math.PI * 2;
		return [Math.cos(a) * r, -0.06, Math.sin(a) * r];
	});
	garland(c, greenOf(h), round, 0.075, fine ? 2 : 0);
	return c;
}
function globes(h: Hall, fine: boolean): Loam {
	const c = new Loam();
	const round = Array.from({ length: 13 }, (_, i): V3 => {
		const a = (i / 12) * Math.PI * 2;
		return [Math.cos(a) * 0.62, 0.12, Math.sin(a) * 0.62];
	});
	garland(c, greenOf(h), round, 0.1, fine ? 2 : 0);
	for (let k = 0; k < 5; k++) {
		const a = (k / 5) * Math.PI * 2;
		const [x, z, y] = k ? [Math.cos(a) * 0.42, Math.sin(a) * 0.42, -0.08] : [0, 0, -0.3];
		ball(c, [x, y, z], 0.17, fine);
		wire(c, [x, y + 0.16, z], [x * 0.3, 0.9, z * 0.3]);
	}
	return c;
}
function ball(c: Loam, [x, y, z]: V3, r: number, fine: boolean): void {
	const n = fine ? 8 : 4;
	const line = Array.from({ length: n + 1 }, (_, i): [number, number] => {
		const a = (i / n) * Math.PI;
		return [Math.max(Math.sin(a) * r, 0.001), -Math.cos(a) * r];
	});
	c.of(0xfff4de, 'lamp').turned([x, y, z], line, fine ? 14 : 7);
}
/** An iron lantern with six panes; `size` 1 is half a metre high. */
export function lantern(c: Loam, [x, y, z]: V3, size: number, fine: boolean): void {
	const s = size;
	const sides = 6;
	c.of(0xffd49a, 'lamp').turned(
		[x, y - 0.42 * s, z],
		[
			[0.1 * s, 0],
			[0.15 * s, 0.34 * s]
		],
		sides
	);
	c.of(0x1d1b19, 'steel').turned(
		[x, y - 0.08 * s, z],
		[
			[0.2 * s, 0],
			[0.08 * s, 0.12 * s],
			[0.03 * s, 0.2 * s]
		],
		sides
	);
	c.turned(
		[x, y - 0.47 * s, z],
		[
			[0.02 * s, 0],
			[0.12 * s, 0.05 * s]
		],
		sides
	);
	if (!fine) return;
	for (let k = 0; k < sides; k++) {
		const a = (k / sides) * Math.PI * 2;
		const [u, w] = [Math.cos(a), Math.sin(a)];
		c.beam(
			[x + u * 0.104 * s, y - 0.42 * s, z + w * 0.104 * s],
			[x + u * 0.156 * s, y - 0.08 * s, z + w * 0.156 * s],
			0.014 * s,
			0.014 * s
		);
	}
}
function lanterns(h: Hall, fine: boolean): Loam {
	const c = new Loam();
	c.of(h.look.wood, 'timber')
		.beam([-0.9, 0.3, 0], [0.9, 0.3, 0], 0.1, 0.12)
		.beam([0, 0.3, -0.9], [0, 0.3, 0.9], 0.1, 0.12);
	for (const [x, z] of [
		[-0.8, 0],
		[0.8, 0],
		[0, -0.8],
		[0, 0.8]
	] as const)
		lantern(c, [x, 0.2, z], 1.1, fine);
	lantern(c, [0, 0.2, 0], 1.7, fine);
	for (const x of [-0.9, 0.9]) wire(c, [x, 0.3, 0], [0, 1.4, 0], 0.012);
	return c;
}
/** A hollow star with long points up and down and shorter ones between, softly lit from inside. */
function star(r: number): Loam {
	const c = new Loam();
	c.of(0x8a7750, 'lamp');
	const waist = r * 0.2;
	const spike = (out: V3, long: number) => {
		const tip: V3 = [out[0] * long, out[1] * long, out[2] * long];
		const u: V3 = Math.abs(out[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
		const v = [
			out[1] * u[2] - out[2] * u[1],
			out[2] * u[0] - out[0] * u[2],
			out[0] * u[1] - out[1] * u[0]
		];
		const w = [
			out[1] * v[2]! - out[2] * v[1]!,
			out[2] * v[0]! - out[0] * v[2]!,
			out[0] * v[1]! - out[1] * v[0]!
		];
		const foot = (i: number): V3 => {
			const a = (i / 4) * Math.PI * 2 + 0.785;
			return [0, 1, 2].map(
				(k) => out[k]! * waist * 0.55 + (v[k]! * Math.cos(a) + w[k]! * Math.sin(a)) * waist
			) as unknown as V3;
		};
		for (let i = 0; i < 4; i++) c.tri(foot(i), foot(i + 1), tip);
	};
	spike([0, 1, 0], r);
	spike([0, -1, 0], r * 1.15);
	for (let k = 0; k < 6; k++) {
		const a = (k / 6) * Math.PI * 2;
		spike([Math.cos(a), 0, Math.sin(a)], k % 3 === 0 ? r : r * 0.72);
	}
	for (let k = 0; k < 6; k++) {
		const a = (k / 6) * Math.PI * 2 + 0.52;
		for (const s of [-1, 1]) spike([Math.cos(a) * 0.72, s * 0.69, Math.sin(a) * 0.72], r * 0.5);
	}
	return c;
}

/** Bulbs under one rib from side to side of the nave, on a batten painted yellow. */
function string(h: Hall, half: number): Loam {
	const c = new Loam();
	const line = slope(h, 0.62, 0, half - 0.25);
	// A soft arch, as if it were bent and not broken at the joints.
	const path: V3[] = [];
	const y0 = line[line.length - 1]![1] - 0.5;
	const top = line[0]![1];
	const n = 34;
	for (let i = 0; i <= n; i++) {
		const t = (i / n) * 2 - 1;
		const x = t * (half - 0.25);
		path.push([
			x,
			Math.min(y0 + (top - y0) * (1 - Math.abs(t) ** 2.1), hullAt(h.tent, x) - 0.55),
			0
		]);
	}
	c.of(0xc99a4a, 'timber').tube(path, 0.02, 4);
	const all = 48;
	for (let i = 0; i <= all; i++) {
		const t = (i / all) * n;
		const k = Math.min(Math.floor(t), n - 1);
		const [p, q, f] = [path[k]!, path[k + 1]!, t - k];
		bulb(c, [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f - 0.05, 0.02], 0.032);
	}
	return c;
}

const near = (shape: (fine: 0 | 1 | 2) => Loam, a: number, b: number) => [
	{ shape: shape(2), until: a },
	{ shape: shape(1), until: b },
	{ shape: shape(0), until: 1e6 }
];

export function* hangings(h: Hall, stock: Stock): Generator<void> {
	const { look, tent } = h;
	const green = greenOf(h);
	const lampOf = { wheel, globe: globes, lantern: lanterns, star: globes }[look.lamp];
	const lamp = stock.kind(
		{ shape: lampOf(h, true), until: 22 },
		{ shape: lampOf(h, false), until: 1e6 }
	);
	yield;
	const tiny = [true, false].map((fine) => {
		const c = new Loam();
		if (look.lamp === 'lantern' || look.lamp === 'wheel') lantern(c, [0, 0.16, 0], 0.62, fine);
		else ball(c, [0, 0, 0], 0.115, fine);
		wire(c, [0, 0.12, 0], [0, 0.34, 0], 0.006);
		return c;
	});
	const small = stock.kind({ shape: tiny[0]!, until: 16 }, { shape: tiny[1]!, until: 1e6 });
	const kinds = new Map<string, number>();
	const once = (key: string, make: () => number): number => {
		if (!kinds.has(key)) kinds.set(key, make());
		return kinds.get(key)!;
	};
	const rope = (l: Extract<Hung, { kind: 'rope' }>): number => {
		const to: V3 = [l.to[0] - l.at[0], l.to[1] - l.at[1], l.to[2] - l.at[2]];
		const key = `rope ${to.map((v) => v.toFixed(1)).join()}`;
		return once(key, () => {
			const make = (fine: 0 | 1 | 2) => {
				const c = garland(
					new Loam(),
					green,
					hanging([0, 0, 0], to, l.sag, fine ? 10 : 6),
					0.12,
					fine
				);
				dressed(h, c, hanging([0, 0, 0], to, l.sag, 10));
				return c;
			};
			return stock.kind(...near(make, 9, 26));
		});
	};
	for (const l of h.hung) {
		const [x, y, z] = l.at;
		if (l.kind === 'bulbs')
			stock.put(
				once('bulbs', () => stock.kind({ shape: string(h, l.half), until: 1e6 })),
				at(0, 0, z + (bare(h) ? 0.2 : 0))
			);
		else if (l.kind === 'rope') stock.put(rope(l), at(x, y, z));
		else if (!('r' in l)) stock.put(l.kind === 'lamp' ? lamp : small, at(x, y, z));
		else if (l.kind === 'star')
			stock.put(
				once(`star ${l.r}`, () => stock.kind({ shape: star(l.r), until: 1e6 })),
				at(x, y, z, z)
			);
		else if (look.drape === 'hops' && Math.abs(x) > 1)
			stock.put(
				once('hops', () => stock.kind(...near((f) => hopRing(l.r, f), 11, 34))),
				at(x, y, z, z * 3)
			);
		else {
			const up = Math.min(ceilingAt(tent, look, x) - y - 0.1, l.r * 2.1);
			const key = `pole ${l.r.toFixed(1)} ${up.toFixed(1)}`;
			stock.put(
				once(key, () => stock.kind(...near((f) => maypole(h, l.r, up, f), 11, 34))),
				at(x, y, z)
			);
		}
		yield;
	}
}

/** What is tied to a garland: ribbons, pennants, glass balls or white globes. */
function dressed({ look }: Hall, c: Loam, line: readonly V3[]): void {
	const [a, b] = [look.paint, 0xf0ead8];
	const mid = line[Math.floor(line.length / 2)]!;
	if (look.drape === 'ribbons' || look.drape === 'fir')
		for (const i of [2, 5, 8]) {
			const [p, q] = [line[i]!, line[i + 1]!];
			const to = (t: number): V3 =>
				[0, 1, 2].map((k) => p[k]! + (q[k]! - p[k]!) * t) as unknown as V3;
			[b, a, 0xe2b53c].forEach((hue, k) => {
				c.of(hue, 'ribbon').tube([to(k * 0.12), to(k * 0.12 + 0.1)], 0.145, 8);
			});
		}
	if (look.lamp === 'globe') ball(c, [mid[0], mid[1] - 0.2, mid[2]], 0.12, false);
	if (look.drape === 'pennants' || look.drape === 'nets')
		for (let i = 1; i < line.length - 1; i++) {
			const p = line[i]!;
			if (look.drape === 'nets') {
				c.of(i % 2 ? 0x2d6e63 : 0x3f6e8c, 'brass').turned(
					[p[0], p[1] - 0.3, p[2]],
					[
						[0.01, 0],
						[0.09, 0.09],
						[0.01, 0.18]
					],
					8
				);
				continue;
			}
			c.of(i % 2 ? a : b, 'flag');
			const d = line[i + 1]!;
			const u = [0, 1, 2].map((k) => (d[k]! - p[k]!) * 0.36);
			c.tri(
				[p[0] - u[0]!, p[1] - u[1]! - 0.08, p[2] - u[2]!],
				[p[0], p[1] - 0.5, p[2]],
				[p[0] + u[0]!, p[1] + u[1]! - 0.08, p[2] + u[2]!]
			);
		}
}
