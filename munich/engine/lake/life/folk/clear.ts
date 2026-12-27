// Leads a round past what stands in its way: trunks, benches, bins, bicycles. The line goes round
// each on whichever side is nearer, and a few steps before and after it is on its own way again.
// It is done once, when the round is laid; nobody is pushed about while they walk.
import { type Body, isPost } from '../../../body';

type Pt = readonly [number, number];
/** Something in the way: its middle and its radius. */
export type Round = { x: number; z: number; r: number };
export type Around = (x: number, z: number) => Iterable<Round>;

/** Metres of free ground wanted on both sides of the line; where that is too much, less. */
const HALF = [1.3, 1.1, 0.9] as const;
/** Metres a line is led aside at most, and how many samples apart two bends become one. */
const [MOST, JOIN] = [2.6, 8] as const;
/** How often the bend is smoothed: about six samples before and after it. */
const PASSES = 80;

/** What stands about, by squares of eight metres. */
export class Posts {
	private readonly cells = new Map<number, Round[]>();

	add(x: number, z: number, r: number): void {
		const key = Math.floor(x / 8) * 4096 + Math.floor(z / 8);
		const list = this.cells.get(key);
		if (list) list.push({ x, z, r });
		else this.cells.set(key, [{ x, z, r }]);
	}

	/** A long body is as many round ones side by side as it is long. */
	body(b: Body): void {
		if (isPost(b)) {
			this.add(b.x, b.z, b.r);
			return;
		}
		const ring = b.rings[0]!;
		const [a, c, d] = [ring[0]!, ring[1]!, ring[2]!];
		const [long, wide] = [
			Math.hypot(c[0] - a[0], c[1] - a[1]),
			Math.hypot(d[0] - c[0], d[1] - c[1])
		];
		const lies = long >= wide;
		const [far, r] = [Math.max(long, wide), Math.min(long, wide) / 2];
		const [u, v] = [lies ? c : d, lies ? a : c];
		const n = Math.max(Math.ceil((far - 2 * r) / 0.4), 1);
		const [mx, mz] = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2];
		for (let k = 0; k <= n; k++) {
			const t = ((k / n - 0.5) * (far - 2 * r)) / (far || 1);
			this.add(mx + (u[0] - v[0]) * t, mz + (u[1] - v[1]) * t, r);
		}
	}

	readonly near: Around = (x, z) => this.about(x, z);
	private *about(x: number, z: number): Generator<Round> {
		const [i, k] = [Math.floor(x / 8), Math.floor(z / 8)];
		for (let a = -1; a <= 1; a++)
			for (let b = -1; b <= 1; b++) yield* this.cells.get((i + a) * 4096 + k + b) ?? [];
	}
}

type Span = readonly [low: number, high: number];

/** What of the line across a sample is taken, for somebody `half` wide on both sides. */
function taken(p: Pt, u: Pt, about: readonly Round[], half: number): Span[] {
	const out: Span[] = [];
	for (const { x, z, r } of about) {
		const [dx, dz] = [x - p[0], z - p[1]];
		const along = dx * u[0] + dz * u[1];
		const reach = (half + r) ** 2 - along * along;
		if (reach <= 0) continue;
		const [at, need] = [dx * u[1] - dz * u[0], Math.sqrt(reach)];
		out.push([at - need, at + need]);
	}
	return out;
}

/** The taken stretch around the line itself, or nothing where the line is free. */
function blocked(spans: readonly Span[]): Span {
	let [low, high] = [0, 0];
	for (let again = true; again; ) {
		again = false;
		for (const [a, b] of spans) {
			if (a >= high || b <= low || (a >= low && b <= high)) continue;
			[low, high, again] = [Math.min(low, a), Math.max(high, b), true];
		}
	}
	return [low, high];
}

/** Runs of samples whose line is taken; two that are near each other are one bend. */
function bends(at: readonly Span[]): [from: number, to: number][] {
	const out: [number, number][] = [];
	at.forEach(([low, high], i) => {
		if (high <= low) return;
		const last = out.at(-1);
		if (last && i - last[1] <= JOIN) last[1] = i;
		else out.push([i, i]);
	});
	return out;
}

/** The same closed line, led round everything that stands closer to it than people walk. */
export function clearOf(line: readonly Pt[], near: Around): Pt[] {
	const n = line.length;
	const ways = line.map((_, i): Pt => {
		const [a, b] = [line[(i + n - 1) % n]!, line[(i + 1) % n]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
	});
	const about = line.map((p) => [...near(...p)]);
	const [least, most] = [new Float64Array(n).fill(-MOST), new Float64Array(n).fill(MOST)];
	const spans = line.map((p, i) => taken(p, ways[i]!, about[i]!, HALF[0]));
	for (const [from, to] of bends(spans.map(blocked)))
		for (const half of HALF) {
			const own: Span[][] = [];
			for (let i = from; i <= to; i++) own.push(taken(line[i]!, ways[i]!, about[i]!, half));
			const holes = own.map(blocked);
			const right = Math.max(...holes.map((h) => h[1]));
			const left = Math.max(...holes.map((h) => -h[0]));
			for (let i = from; i <= to; i++) spans[i] = own[i - from]!;
			if (Math.min(right, left) > MOST) continue;
			holes.forEach(([low, high], k) => {
				if (high <= low) return;
				if (right <= left) least[from + k] = high;
				else most[from + k] = low;
			});
			break;
		}
	// The nearest thing on the other side of the way leaves its own edge.
	spans.forEach((own, i) => {
		const at = least[i]! > 0 ? least[i]! : Math.min(most[i]!, 0);
		for (const [a, b] of own) {
			if (a >= at) most[i] = Math.min(most[i]!, a);
			if (b <= at) least[i] = Math.max(least[i]!, b);
		}
	});
	let off = new Float64Array(n);
	for (let pass = 0; pass < PASSES; pass++) {
		const next = new Float64Array(n);
		for (let i = 0; i < n; i++) {
			const even = (off[(i + n - 1) % n]! + 2 * off[i]! + off[(i + 1) % n]!) / 4;
			next[i] = Math.min(Math.max(even, least[i]!), most[i]!);
		}
		off = next;
	}
	return line.map((p, i): Pt => {
		const [u, by] = [ways[i]!, off[i]!];
		return [p[0] + u[1] * by, p[1] - u[0] * by];
	});
}
