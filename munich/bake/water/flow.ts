// Where the water runs and how fast. A pressure is evened out over all cells, falling from every
// stream's beginning to its end; water follows it, around islands and along the banks. Its speed
// then comes from what the stream carries and how much room it has here: narrow or shallow is
// fast. Behind a pier it turns back on itself.
import type { Pt } from '../../city/geo';
import { along, type Cells, cellAt, xOf, zOf } from './cells';
import { type Run, pointAt } from './courses';
import { binOf, type Places } from './bed';
import { solve } from './solve';
import { soften } from './levels';

/** Metres a second no water in the city runs faster than. */
export const FASTEST = 5.5;

export type Pier = { at: Pt; along: Pt; half: number; long: number };
export type Flow = { x: Float32Array; z: Float32Array };
type Ask = {
	cells: Cells;
	edge: Float32Array;
	bed: Float32Array;
	level: Float32Array;
	lake: Uint8Array;
	runs: readonly Run[];
	places: Places;
	piers: readonly Pier[];
};

const wetDepth = (bed: number) => Math.max(-bed, 0);

/** Which cells a pier stands in. */
function blocked(cells: Cells, piers: readonly Pier[]): Uint8Array {
	const out = new Uint8Array(cells.count);
	for (const { at, along: way, half, long } of piers) {
		const a: Pt = [at[0] - (way[0] * long) / 2, at[1] - (way[1] * long) / 2];
		const b: Pt = [at[0] + (way[0] * long) / 2, at[1] + (way[1] * long) / 2];
		along(a, b, half, (c, r) => {
			const i = cells.at(c, r);
			if (i >= 0) out[i] = 1;
		});
	}
	return out;
}

/** The pressure: fixed where a stream comes in and where it leaves, evened out between. */
function pressure({ cells, edge, bed, level, runs }: Ask, shut: Uint8Array): Float32Array {
	const value = level.slice();
	const known = new Uint8Array(cells.count);
	runs.forEach((run, r) => {
		const long = run.far.at(-1)!;
		for (const [s, end] of [
			[0, 0],
			[long, 1]
		] as const) {
			const p = pointAt(run.line, run.far, s);
			const joins = runs.some((o, k) => {
				if (k === r) return false;
				return o.line.some((q, i) => i > 0 && nearSide(o.line[i - 1]!, q, p) < 14);
			});
			if (joins) continue;
			// One row of cells across the stream, or the water would stand still in a round patch.
			const q = pointAt(run.line, run.far, end ? long - 2 : 2);
			const step = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
			const [ux, uz] = [(q[0] - p[0]) / step, (q[1] - p[1]) / step];
			along(p, p, 9, (c, w) => {
				const i = cells.at(c, w);
				if (i < 0) return;
				if (Math.abs((xOf(cells, i) - p[0]) * ux + (zOf(cells, i) - p[1]) * uz) > 0.8) return;
				known[i] = 1;
				value[i] = run.level[end ? run.level.length - 1 : 0]!;
			});
		}
	});
	const ease = Float32Array.from(bed, (b, i) =>
		edge[i]! > 0 && !shut[i] ? 0.0004 + wetDepth(b) ** 1.6 : 0
	);
	solve(cells, {
		known,
		value,
		pass: (i, j) => {
			const [a, b] = [ease[i]!, ease[j]!];
			return a > 0 && b > 0 ? (2 * a * b) / (a + b) : 0;
		}
	});
	return value;
}

function nearSide(a: Pt, b: Pt, p: Pt): number {
	const long2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1e-6;
	const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long2;
	const u = Math.min(Math.max(t, 0), 1);
	return Math.hypot(a[0] + (b[0] - a[0]) * u - p[0], a[1] + (b[1] - a[1]) * u - p[1]);
}

export function flowOf(ask: Ask): Flow {
	const { cells, edge, bed, lake, runs, places } = ask;
	const shut = blocked(cells, ask.piers);
	const push = pressure(ask, shut);
	const n = cells.count;
	const [x, z] = [new Float32Array(n), new Float32Array(n)];
	const slope = (i: number, ahead: number, behind: number) => {
		const [a, b] = [cells.next[ahead]![i]!, cells.next[behind]![i]!];
		// No water passes through a pier, so what is written there is no pressure.
		const ok = (j: number) => j >= 0 && !shut[j] && edge[j]! > 0 && wetDepth(bed[j]!) > 0;
		if (ok(a) && ok(b)) return (push[a]! - push[b]!) / 2;
		return ok(a) ? push[a]! - push[i]! : ok(b) ? push[i]! - push[b]! : 0;
	};
	for (let i = 0; i < n; i++) {
		if (edge[i]! <= 0 || lake[i] || shut[i]) continue;
		const ease = wetDepth(bed[i]!) ** 0.6;
		x[i] = -slope(i, 0, 1) * ease;
		z[i] = -slope(i, 2, 3) * ease;
	}
	// What passes a cross-section is what the stream carries there.
	const room = runs.map((r) => new Float32Array(binOf(r.far.at(-1)!) + 1));
	const moved = room.map((r) => new Float32Array(r.length));
	for (let i = 0; i < n; i++) {
		const r = places.run[i]!;
		if (r < 0 || edge[i]! <= 0) continue;
		const deep = wetDepth(bed[i]!);
		room[r]![binOf(places.at[i]!)]! += deep / 4;
		moved[r]![binOf(places.at[i]!)]! += (Math.hypot(x[i]!, z[i]!) * deep) / 4;
	}
	const scale = runs.map((run, r) =>
		even(even(moved[r]!, 5), 4).map((m) => run.carries / (m || 1))
	);
	const wide = room.map((r) => even(r, 4));
	for (let i = 0; i < n; i++) {
		const r = places.run[i]!;
		if (r < 0) continue;
		const k = scale[r]![binOf(places.at[i]!)]!;
		const fast = Math.hypot(x[i]!, z[i]!) * k;
		// No single thread runs far ahead of the stream around it.
		const mean = runs[r]!.carries / Math.max(wide[r]![binOf(places.at[i]!)]!, 0.4);
		const most = Math.min(FASTEST, 2.2 * mean + 0.3);
		const held = fast > 0 ? (k * most * Math.tanh(fast / most)) / fast : 0;
		x[i]! *= held;
		z[i]! *= held;
	}
	soften(cells, x, (i) => (edge[i]! > 0 ? 0.5 : 0), 2);
	soften(cells, z, (i) => (edge[i]! > 0 ? 0.5 : 0), 2);
	for (const pier of ask.piers) turn(cells, pier, x, z);
	notUphill(ask, x, z);
	return { x, z };
}

/** Takes out of every current what would carry it up a slope of the water. */
function notUphill({ cells, edge, level }: Ask, x: Float32Array, z: Float32Array): void {
	const lean = (i: number, ahead: number, behind: number) => {
		const [a, b] = [cells.next[ahead]![i]!, cells.next[behind]![i]!];
		const at = (j: number) => (j >= 0 && edge[j]! > 0 ? level[j]! : level[i]!);
		return at(a) - at(b);
	};
	for (let i = 0; i < cells.count; i++) {
		if (edge[i]! <= 0) continue;
		const [gx, gz] = [lean(i, 0, 1), lean(i, 2, 3)];
		const up = x[i]! * gx + z[i]! * gz;
		const steep = gx * gx + gz * gz;
		// At the foot of a sill only what really pours down it moves; the rest is a still corner.
		if (steep > 0.0012 && up > -0.3 * Math.sqrt(steep)) {
			x[i] = z[i] = 0;
			continue;
		}
		if (up > 0 && steep >= 1e-6) {
			x[i] = x[i]! - (gx * up) / steep;
			z[i] = z[i]! - (gz * up) / steep;
		}
		// The mean slope can hide a step on one side: no current goes on into a higher cell.
		const higher = (way: number) => {
			const j = cells.next[way]![i]!;
			return j >= 0 && edge[j]! > 0 && level[j]! > level[i]! + 0.004;
		};
		if (higher(x[i]! > 0 ? 0 : 1)) x[i] = 0;
		if (higher(z[i]! > 0 ? 2 : 3)) z[i] = 0;
	}
}

const even = (bins: Float32Array, reach: number): Float32Array =>
	Float32Array.from(bins, (_, b) => {
		let [sum, all] = [0, 0];
		for (let k = Math.max(0, b - reach); k <= Math.min(bins.length - 1, b + reach); k++, all++)
			sum += bins[k]!;
		return sum / all;
	});

/** The quiet water behind a pier: it runs back towards it in two slow whirls, side by side. */
function turn(cells: Cells, pier: Pier, x: Float32Array, z: Float32Array): void {
	const { at, along: way, half, long } = pier;
	const tail: Pt = [at[0] + (way[0] * long) / 2, at[1] + (way[1] * long) / 2];
	const end: Pt = [tail[0] + way[0] * half * 14, tail[1] + way[1] * half * 14];
	const probe = cellAt(cells, [tail[0] - way[1] * half * 2.5, tail[1] + way[0] * half * 2.5]);
	const speed = probe < 0 ? 0 : Math.hypot(x[probe]!, z[probe]!);
	along(tail, end, half * 3, (c, r) => {
		const i = cells.at(c, r);
		if (i < 0) return;
		const [px, pz] = [xOf(cells, i) - tail[0], zOf(cells, i) - tail[1]];
		const u = (px * way[0] + pz * way[1]) / half;
		const v = (pz * way[0] - px * way[1]) / half;
		if (u < -0.5) return;
		const shade = Math.exp(-((v / 1.15) ** 2)) * Math.exp(-Math.max(u, 0) / 5);
		const swirl = speed * 0.55 * v * (1 - u / 3.2) * Math.exp(-(v * v) / 1.6 - u / 2.4);
		const keep = 1 - 1.3 * shade;
		x[i] = x[i]! * keep - way[1] * swirl * -1;
		z[i] = z[i]! * keep + way[0] * swirl * -1;
	});
}

/** How broken the water is, 0..1: fast and shallow makes waves, and a weir makes foam below it. */
export function roughOf(
	{ cells, edge, bed, level, lake }: Ask,
	{ x, z }: Flow,
	weir: Float32Array
): Float32Array {
	// A blurred copy tells whether a cell lies below a weir or above it.
	const mean = level.slice();
	soften(cells, mean, (i) => (edge[i]! > 0 && weir[i]! < 15 ? 1 : 0), 60);
	const rough = Float32Array.from(edge, (e, i) => {
		if (e <= 0 || lake[i]) return 0;
		const speed = Math.hypot(x[i]!, z[i]!);
		const froude = speed / Math.sqrt(9.81 * Math.max(-bed[i]!, 0.12));
		const waves = 0.62 * Math.min(Math.max((froude - 0.22) / 0.75, 0), 1);
		const below = level[i]! < mean[i]! - 0.004;
		const reach = below ? 5.5 : 0.7;
		return Math.max(waves, weir[i]! < 15.5 ? Math.exp(-Math.max(weir[i]! - 1, 0) / reach) : 0);
	});
	soften(cells, rough, (i) => (edge[i]! > 0 ? 0.7 : 0), 3);
	return rough;
}
