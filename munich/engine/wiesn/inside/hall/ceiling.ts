// The cloth over everybody's heads: the canvas of the tent, seen from below with the day behind
// it, and what each hall hangs under it: scalloped lengths, lozenges, a sky, or a boarded ceiling.
import { ceilingAt, hullAt } from '../hull';
import type { Hall } from '../plan';
import { Loam, type V2, type V3 } from './clay';

/** Corners along x for a sheet: close enough that a sag looks round. */
function across(h: Hall, step: number): number[] {
	const { nave, half } = h;
	const row = (from: number, to: number) => {
		const n = Math.max(Math.round((to - from) / step), 1);
		return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
	};
	return [
		...row(-half, -nave - 0.03),
		...row(-nave + 0.03, nave - 0.03),
		...row(nave + 0.03, half)
	];
}

/** A net of corners over x and z whose normal follows its own bends; seen from below. */
function sheet(
	c: Loam,
	xs: readonly number[],
	zs: readonly number[],
	high: (x: number, z: number) => number,
	gap: (x0: number, x1: number) => boolean
): void {
	const first = c.corners;
	const d = 0.05;
	for (const z of zs)
		for (const x of xs) {
			const [sx, sz] = [
				(high(x + d, z) - high(x - d, z)) / (2 * d),
				(high(x, z + d) - high(x, z - d)) / (2 * d)
			];
			const l = Math.hypot(sx, 1, sz);
			c.corner([x, high(x, z), z], [sx / l, -1 / l, sz / l], [x, z]);
		}
	const w = xs.length;
	for (let j = 1; j < zs.length; j++)
		for (let i = 1; i < w; i++) {
			if (gap(xs[i - 1]!, xs[i]!)) continue;
			const p = first + j * w + i;
			c.index.push(p - w - 1, p - w, p, p - w - 1, p, p - 1);
		}
}

/** No cloth crosses the step at the nave's edge. */
const step =
	({ nave }: Hall) =>
	(a: number, b: number) =>
		(a < -nave && b > -nave) || (a < nave && b > nave);

/** The canvas itself, just under the one that is drawn from outside. */
export function canvas(h: Hall): Loam {
	const c = new Loam();
	const { tent, ribs, look } = h;
	const bay = -ribs[1]!;
	const green = look.ceiling === 'strips' && look.bulbs ? look.cloth[1] : 0xf6f3ea;
	const n = ribs.length - 1;
	const zs = Array.from({ length: n * 2 + 1 }, (_, i) => (-i * bay) / 2);
	c.of(green, 'canvas');
	const high = (x: number, z: number) =>
		hullAt(tent, x) - 0.02 - 0.1 * Math.sin((-z / bay) * Math.PI) ** 2;
	sheet(c, across(h, 4), zs, high, step(h));
	return c;
}

/** Lengths of printed cloth across the nave and the aisles, one to a bay: nailed along one rib,
 * their free edge hangs in scallops. */
function lengths(h: Hall, c: Loam): void {
	const { tent, look, ribs, nave, half } = h;
	const bay = -ribs[1]!;
	const wide = 2.4;
	const row = (from: number, to: number, bows: number, at: number, way: number) => {
		const xs = Array.from(
			{ length: bows * 8 + 1 },
			(_, i) => from + ((to - from) * i) / (bows * 8)
		);
		const zs = [0, 0.25, 0.5, 0.75, 1];
		const first = c.corners;
		for (const t of zs)
			xs.forEach((x, i) => {
				const u = (i / 8) % 1;
				const bow = 4 * u * (1 - u);
				const y = ceilingAt(tent, look, x) + 0.26;
				// Along the rib it is nailed every hand's breadth, at the free edge only at the knots.
				const sag = bow * (0.12 + 0.55 * t) + 0.34 * t * t;
				const z = at + way * t * wide * (1 - 0.1 * bow);
				c.corner([x, y - sag, z], [0.25 * (u - 0.5), -0.9, way * 0.35], [x, t * wide - 1.2]);
			});
		const w = xs.length;
		for (let j = 1; j < zs.length; j++)
			for (let i = 1; i < w; i++) {
				const p = first + j * w + i;
				c.index.push(p - w - 1, p - w, p, p - w - 1, p, p - 1);
			}
	};
	c.of(0xffffff, 'ceiling');
	const n = Math.max(Math.round(nave / 3.2), 2);
	const m = Math.max(Math.round((half - nave) / 3.2), 2);
	for (let i = 1; i < ribs.length - 1; i++) {
		const z = ribs[i]!;
		if (-z + bay > tent.deep) continue;
		row(-nave + 0.1, nave - 0.1, n * 2, z - 0.15, -1);
		for (const s of [-1, 1]) {
			const [a, b] = [nave + 0.1, half - 0.1];
			row(s > 0 ? a : -b, s > 0 ? b : -a, m, z - 0.15, -1);
		}
	}
}

/** One cloth from the doors to the kitchens that sags between the ribs. */
function sky(h: Hall, c: Loam, sag: number, down: number): void {
	const { tent, look, ribs } = h;
	const bay = -ribs[1]!;
	const per = 6;
	const n = (ribs.length - 1) * per;
	const zs = Array.from({ length: n + 1 }, (_, i) => (-i * bay) / per);
	const high = (x: number, z: number) =>
		ceilingAt(tent, look, x) - down - sag * Math.abs(Math.sin((-z / bay) * Math.PI)) ** 0.8;
	c.of(0xffffff, 'ceiling');
	sheet(c, across(h, 1.6), zs, high, step(h));
}

/** Boards from rib to rib, a beam under every joint, and a band of light along the ridge. */
function boarded(h: Hall, c: Loam): void {
	const { tent, look, ribs, nave, half } = h;
	const open = look.drop > 0 ? 0 : nave * 0.3;
	const high = (x: number) => ceilingAt(tent, look, x);
	const parts: V2[] = [];
	const cuts = [open, nave * 0.45, nave * 0.75, nave - 0.03, nave + 0.03, tent.wide * 0.38, half];
	cuts.slice(1).forEach((x, i) => parts.push([cuts[i]!, x]));
	c.of(look.wood, 'boards');
	const long = tent.deep;
	for (const s of [-1, 1])
		for (const [a, b] of parts) {
			if (b - a < 0.1) continue;
			const four: V3[] = [
				[s * a, high(a + 0.001), 0],
				[s * a, high(a + 0.001), -long],
				[s * b, high(b - 0.001), -long],
				[s * b, high(b - 0.001), 0]
			];
			c.pane(four[0]!, four[1]!, four[2]!, four[3]!, [0, a], [long, b - a]);
		}
	c.of(look.wood, 'timber');
	for (const z of ribs) {
		if (z < h.room.z0 - 6 || z > h.room.z1) continue;
		for (const s of [-1, 1])
			for (const [a, b] of parts)
				if (b - a > 0.1)
					c.beam(
						[s * a, high(a + 0.001) - 0.09, z],
						[s * (Math.abs(b - nave) < 0.05 ? b - 0.1 : b), high(b - 0.001) - 0.09, z],
						0.24,
						0.22
					);
	}
	if (open)
		for (const s of [-1, 1])
			c.of(look.paint, 'timber').beam(
				[s * open, high(open) - 0.1, 0],
				[s * open, high(open) - 0.1, -long],
				0.2,
				0.26
			);
}

export function ceiling(h: Hall): Loam {
	const c = new Loam();
	const { ceiling: kind } = h.look;
	if (kind === 'strips') lengths(h, c);
	else if (kind === 'boards') boarded(h, c);
	else if (kind === 'rauten') sky(h, c, 0.34, -0.05);
	else sky(h, c, 0.16, 0);
	return c;
}
