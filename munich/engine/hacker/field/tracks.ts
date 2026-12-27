// The tracks west of the main station as the map has them: fifty-five kilometres of rails under
// one bridge. Pieces that run on into each other are joined, so that a train finds its way.
import type { Pt } from '../../../city/geo';
import type { HeightAt } from '../../../city/height';
import type { Arrays } from '../../../city/pack';
import { SPAN, SPANS, VAULT, at, LONG } from '../plan';

/** The field of tracks, from the rim of the map to the roof of the main station. */
export const FIELD = { west: -2812, east: -1150, north: -660, south: -215 } as const;
/** Metres the ballast, the sleepers and the top of the rails lie over the land. */
export const BALLAST = 0.12;
export const SLEEPER = 0.24;
export const RAIL = 0.4;
/** From the middle of one rail's head to the other's. */
export const GAUGE = 1.507;

export type Track = {
	line: Pt[];
	/** Metres along it at each point, and heights of the top of the rails. */
	from: number[];
	high: number[];
	long: number;
	/** Concrete sleepers on the lines that are driven fast, wood in the yard. */
	wood: boolean;
};

export type Box = { west: number; east: number; north: number; south: number };

/** The map's railway lines in the field, or in another box. */
export function linesOf(
	{ meta, arrays }: { meta: unknown; arrays: Arrays },
	{ west, east, north, south }: Box = FIELD
): Pt[][] {
	const inField = ([x, z]: Pt) => x > west && x < east && z > north && z < south;
	const { kinds } = meta as { kinds: string[] };
	const { info, points } = arrays as { info: Uint16Array; points: Int32Array };
	const rail = kinds.indexOf('rail-standard_gauge');
	const out: Pt[][] = [];
	for (let i = 0, p = 0; i < info.length; i += 5) {
		const n = info[i + 4]!;
		if (info[i] === rail) {
			let run: Pt[] = [];
			for (let k = 0; k <= n; k++) {
				const q: Pt = [points[(p + k) * 2]! / 100, points[(p + k) * 2 + 1]! / 100];
				if (k < n && inField(q)) run.push(q);
				else {
					if (run.length > 1) out.push(run);
					run = [];
				}
			}
		}
		p += n;
	}
	return out;
}

/** The map draws the last piece to the rim with one far corner; nothing of it lies in the field. */
const key = ([x, z]: Pt) => `${Math.round(x * 20)},${Math.round(z * 20)}`;
const wayOut = (line: Pt[], tail: boolean): Pt => {
	const [p, q] = tail ? [line[line.length - 1]!, line[line.length - 2]!] : [line[0]!, line[1]!];
	const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
	return [(p[0] - q[0]) / l, (p[1] - q[1]) / l];
};

/** Joins pieces that meet end to end and run on nearly straight. */
export function joined(lines: readonly Pt[][]): Pt[][] {
	type End = { i: number; tail: boolean; way: Pt };
	const meet = new Map<string, End[]>();
	lines.forEach((line, i) => {
		for (const tail of [false, true]) {
			const k = key(tail ? line[line.length - 1]! : line[0]!);
			meet.set(k, [...(meet.get(k) ?? []), { i, tail, way: wayOut(line, tail) }]);
		}
	});
	const next = new Map<string, End>();
	for (const ends of meet.values()) {
		const fits = ends.flatMap((a, k) =>
			ends
				.slice(k + 1)
				.map((b) => ({ a, b, bend: a.way[0] * b.way[0] + a.way[1] * b.way[1] }))
				.filter((f) => f.bend < -0.985 && f.a.i !== f.b.i)
		);
		const used = new Set<End>();
		for (const { a, b } of fits.sort((p, q) => p.bend - q.bend)) {
			if (used.has(a) || used.has(b)) continue;
			used.add(a).add(b);
			next.set(`${a.i}:${a.tail}`, b);
			next.set(`${b.i}:${b.tail}`, a);
		}
	}
	const done = new Set<number>();
	const run = (i: number, tail: boolean): Pt[] => {
		const out: Pt[] = [];
		let now: { i: number; tail: boolean } | undefined = { i, tail };
		while (now && !done.has(now.i)) {
			done.add(now.i);
			const line = lines[now.i]!;
			const own = now.tail ? [...line].reverse() : line;
			out.push(...(out.length ? own.slice(1) : own));
			now = next.get(`${now.i}:${!now.tail}`);
		}
		return out;
	};
	const out: Pt[][] = [];
	const order = lines.map((l, i) => ({ i, l: l.length })).sort((a, b) => b.l - a.l);
	for (const { i } of order) {
		if (done.has(i)) continue;
		const ahead = run(i, false);
		const back = next.get(`${i}:false`);
		const behind = back && !done.has(back.i) ? run(back.i, back.tail) : [];
		out.push([...behind.reverse().slice(0, -1), ...ahead]);
	}
	return out.filter((l) => l.length > 1);
}

/** Rounds the corners of a line and gives it a point every few metres, more of them in bends. */
export function eased(line: readonly Pt[], step = 9): Pt[] {
	const out: Pt[] = [];
	for (let i = 0; i + 1 < line.length; i++) {
		const [p0, p1, p2, p3] = [
			line[Math.max(i - 1, 0)]!,
			line[i]!,
			line[i + 1]!,
			line[Math.min(i + 2, line.length - 1)]!
		];
		const long = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
		const n = Math.max(Math.round(long / step), 1);
		// Tangents of the length of this piece only: a long neighbour must not swing a short one out.
		const tangent = (a: Pt, b: Pt, c: Pt): Pt => {
			const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
			const v: Pt = [
				(b[0] - a[0]) / l1 + (c[0] - b[0]) / l2,
				(b[1] - a[1]) / l1 + (c[1] - b[1]) / l2
			];
			const l = Math.hypot(...v) || 1;
			return [(v[0] / l) * long, (v[1] / l) * long];
		};
		const [m1, m2] = [
			i ? tangent(p0, p1, p2) : ([p2[0] - p1[0], p2[1] - p1[1]] as Pt),
			i + 2 < line.length ? tangent(p1, p2, p3) : ([p2[0] - p1[0], p2[1] - p1[1]] as Pt)
		];
		for (let k = 0; k < n; k++) {
			const u = k / n;
			const [u2, u3] = [u * u, u * u * u];
			const h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, 3 * u2 - 2 * u3, u3 - u2];
			out.push([
				h[0]! * p1[0] + h[1]! * m1[0] + h[2]! * p2[0] + h[3]! * m2[0],
				h[0]! * p1[1] + h[1]! * m1[1] + h[2]! * p2[1] + h[3]! * m2[1]
			]);
		}
	}
	out.push([...line[line.length - 1]!]);
	return out;
}

export function lay(lines: readonly Pt[][], land: HeightAt): Track[] {
	return joined(lines).map((raw, i) => {
		const line = eased(raw);
		const from = [0];
		for (let k = 1; k < line.length; k++)
			from.push(
				from[k - 1]! + Math.hypot(line[k]![0] - line[k - 1]![0], line[k]![1] - line[k - 1]![1])
			);
		const long = from[from.length - 1]!;
		return {
			...{ line, from, long, wood: long < 420 && i % 3 !== 0 },
			high: line.map((p) => land(...p) + RAIL)
		};
	});
}

export type Spot = { x: number; y: number; z: number; ux: number; uz: number; slope: number };
export const spot = (): Spot => ({ x: 0, y: 0, z: 0, ux: 1, uz: 0, slope: 0 });

/** A place on a track; before its beginning and after its end it runs straight on. */
export function along({ line, from, high }: Track, s: number, out: Spot): Spot {
	let [a, b] = [0, line.length - 1];
	while (b - a > 1) {
		const m = (a + b) >> 1;
		if (from[m]! <= s) a = m;
		else b = m;
	}
	const long = from[b]! - from[a]! || 1;
	const u = (s - from[a]!) / long;
	const [p, q] = [line[a]!, line[b]!];
	out.x = p[0] + (q[0] - p[0]) * u;
	out.z = p[1] + (q[1] - p[1]) * u;
	out.y = high[a]! + (high[b]! - high[a]!) * Math.min(Math.max(u, 0), 1);
	out.ux = (q[0] - p[0]) / long;
	out.uz = (q[1] - p[1]) / long;
	out.slope = (high[b]! - high[a]!) / long;
	return out;
}

/** Where tracks pass under the bridge: metres along it, sorted, at `t` metres beside its middle. */
export function crossings(lines: readonly (readonly Pt[])[], t = 0): number[] {
	const [a, b] = [at(0, t), at(LONG, t)];
	const [ux, uz] = [(b[0] - a[0]) / LONG, (b[1] - a[1]) / LONG];
	const out: number[] = [];
	for (const line of lines)
		for (let i = 1; i < line.length; i++) {
			const f = ([x, z]: Pt): Pt => [
				(x - a[0]) * ux + (z - a[1]) * uz,
				(z - a[1]) * ux - (x - a[0]) * uz
			];
			const [p, q] = [f(line[i - 1]!), f(line[i]!)];
			if (p[1] * q[1] > 0 || p[1] === q[1]) continue;
			const s = p[0] + ((q[0] - p[0]) * p[1]) / (p[1] - q[1]);
			if (s > -SPAN && s < SPANS * SPAN + VAULT) out.push(s);
		}
	return out.sort((p, q) => p - q);
}
