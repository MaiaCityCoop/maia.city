// Where clouds stand, as a map that repeats after 12 km. Fair weather is made of heaps whose sizes
// follow the law counted on real skies: many scraps, some clouds, very few giants. The small ones
// keep company with the big ones, and all of them gather in streets along the wind.
import { hash, Lattice } from './lattice';

export const MAP = 512;
/** Metres across. */
const WIDE = 12000;
/** The widest heap's half width in metres, how many heaps a fair day has, and how many come more. */
const GIANT = 1000;
const HEAPS = 520;
const MORE = 160;
/** Red holds the way to a heap's rim in metres, from outside to deep inside. */
export const RIM = { least: -700, span: 1600 };
/** Along the wind, and how many streets lie side by side on the map. */
const ALONG = [0.857, 0.515] as const;

export type Heap = { x: number; y: number; r: number; age: number };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
};
const rand = (i: number, k: number) => hash(i, k, 7, 91) / 4294967296;
/** The shortest way between two places on a map that repeats. */
const near = (d: number) => d - Math.round(d / WIDE) * WIDE;

/** Half width of the heap at a place in the row of sizes: ten times as small, forty times as many. */
const wideAt = (i: number) => GIANT * (1 + i / 5) ** -0.62;

/** All heaps, the biggest first. */
export function heaps(): Heap[] {
	const bend = new Lattice(4, 61);
	// Three streets across the map; whole numbers, so that they close where it repeats.
	const street = (x: number, y: number) => {
		const [u, v] = [x / WIDE, y / WIDE];
		const wave = Math.cos((-2 * u + 3 * v + bend.noise(u, v, 0.2) * 0.45) * 2 * Math.PI);
		return wave * 0.5 + bend.noise(u, v, 0.7) * 1.1;
	};
	const out: Heap[] = [];
	for (let i = 0; i < HEAPS + MORE; i++) {
		const r = wideAt(i) * mix(0.85, 1.15, rand(i, 1));
		const with_ = i > 7 && rand(i, 2) < 0.62;
		let [best, x, y] = [-Infinity, 0, 0];
		for (let n = 0; n < 12; n++) {
			let [px, py] = [rand(i, 10 + n * 2) * WIDE, rand(i, 11 + n * 2) * WIDE];
			if (with_) {
				// A smaller one beside a bigger one, more often before or behind it than at its side.
				const by = out[Math.floor(rand(i, 40 + n) ** 1.6 * Math.min(i, 46))]!;
				const [turn, off] = [
					rand(i, 60 + n) * 2 * Math.PI,
					by.r * mix(0.8, 1.7, rand(i, 80 + n)) + r
				];
				const [a, b] = [Math.cos(turn) * off * 1.25, Math.sin(turn) * off * 0.85];
				px = by.x + a * ALONG[0] - b * ALONG[1];
				py = by.y + a * ALONG[1] + b * ALONG[0];
			}
			let room = 1;
			for (const o of out.slice(0, 60)) {
				const d = Math.hypot(near(o.x - px), near(o.y - py)) / (o.r + r);
				room = Math.min(room, d);
			}
			const good = street(px, py) + Math.min(room, 1) * 2;
			if (good > best) [best, x, y] = [good, px, py];
		}
		// The last ones are not there yet: they come up between the others when the sky fills.
		const there = i < HEAPS ? r : -260 * rand(i, 3);
		out.push({ x, y, r: there, age: clamp(rand(i, 4) * 1.15 - 0.15 + (r < 160 ? 0.3 : 0)) });
	}
	return out;
}

type Rims = { deep: Float32Array; age: Float32Array };
/** Metres over which two lobes grow into one. */
const JOIN = 45;

/** Adds one lobe of a heap: the way to its rim, and how old the cloud is there. */
function lobe({ deep, age }: Rims, size: number, h: Heap, x: number, y: number, r: number): void {
	const texel = WIDE / size;
	const reach = Math.ceil((r - RIM.least) / texel);
	const [ci, cj] = [Math.round(x / texel), Math.round(y / texel)];
	for (let j = cj - reach; j <= cj + reach; j++)
		for (let i = ci - reach; i <= ci + reach; i++) {
			const v = r - Math.hypot(i * texel - x, j * texel - y);
			const p = (((j % size) + size) % size) * size + (((i % size) + size) % size);
			const was = deep[p]!;
			if (v < was - JOIN) continue;
			// The side the wind blows to is the older one: there a cloud comes apart.
			const lee = ((i * texel - h.x) * ALONG[0] + (j * texel - h.y) * ALONG[1]) / Math.max(h.r, 60);
			const t = clamp(0.5 + (v - was) / (2 * JOIN));
			deep[p] = mix(was, v, t) + JOIN * t * (1 - t);
			age[p] = mix(age[p]!, clamp(h.age * 0.75 + 0.18 + lee * 0.4), t);
		}
}

/** The way to the nearest rim everywhere, more than nothing inside a heap, and the heaps' age. */
export function rims(size = MAP): Rims {
	const out = { deep: new Float32Array(size * size), age: new Float32Array(size * size) };
	out.deep.fill(RIM.least);
	out.age.fill(0.8);
	heaps().forEach((h, i) => {
		if (h.r < 45) return lobe(out, size, h, h.x, h.y, h.r);
		const lobes = Math.round(Math.min(3 + h.r / 60, 20));
		for (let n = 0; n < lobes; n++) {
			const [turn, off] = [rand(i, 200 + n) * 2 * Math.PI, Math.sqrt(rand(i, 230 + n)) * h.r];
			const [a, b] = [Math.cos(turn) * off * 0.85, Math.sin(turn) * off * 0.55];
			const r = h.r * mix(0.28, 0.62, rand(i, 260 + n) ** 1.5);
			const x = h.x + a * ALONG[0] - b * ALONG[1];
			const y = h.y + a * ALONG[1] + b * ALONG[0];
			lobe(out, size, h, x, y, r);
		}
	});
	return out;
}

/** Turns any values into ranks: afterwards a share c of the map is higher than 1 - c. */
function even(values: Float32Array): Float32Array {
	const bins = new Uint32Array(8192);
	let [least, most] = [Infinity, -Infinity];
	for (const v of values) {
		least = Math.min(least, v);
		most = Math.max(most, v);
	}
	const bin = (v: number) => Math.min(Math.floor(((v - least) / (most - least)) * 8191), 8191);
	for (const v of values) bins[bin(v)]!++;
	for (let i = 1; i < bins.length; i++) bins[i]! += bins[i - 1]!;
	return values.map((v) => bins[bin(v)]! / values.length);
}

/** Reads a field between its texels, bent by noise, so that no heap keeps a round outline. */
function bent(from: Float32Array, size: number, x: number, y: number): number {
	const [u, v] = [x * size, y * size];
	const [i, j] = [Math.floor(u), Math.floor(v)];
	const at = (a: number, b: number) =>
		from[((((j + b) % size) + size) % size) * size + ((((i + a) % size) + size) % size)]!;
	return mix(mix(at(0, 0), at(1, 0), u - i), mix(at(0, 1), at(1, 1), u - i), v - j);
}

/**
 * Red: the way to the rim of the fair weather's heaps, in the metres of RIM. Green: broad sheets, as
 * ranks, so the share they cover can be asked for. Blue: how tall a place grows, a rank as well.
 * Alpha: how old a cloud is there, 0 growing and firm, 1 coming apart.
 */
export function cloudMap(size = MAP): Uint8Array {
	// Noise bends the rims, which hides that they were drawn at half the size.
	const half = size / 2;
	const { deep, age } = rims(half);
	const [one, two, three] = [0, 0, 0].map(() => new Float32Array(size * size));
	const old = new Float32Array(size * size);
	const [bendX, bendY] = [new Lattice(26, 31), new Lattice(26, 32)];
	const [fineX, fineY] = [new Lattice(70, 33), new Lattice(70, 34)];
	const rough = new Lattice(56, 24);
	const sheet = [4, 9, 20, 44].map((n) => new Lattice(n, 21 + n));
	const [hills, bumps] = [new Lattice(5, 29), new Lattice(17, 30)];
	for (let j = 0, at = 0; j < size; j++)
		for (let i = 0; i < size; i++, at++) {
			const [x, y] = [i / size, j / size];
			const bx = x + bendX.noise(x, y, 0.3) * 0.0085 + fineX.noise(x, y, 0.3) * 0.0036;
			const by = y + bendY.noise(x, y, 0.3) * 0.0085 + fineY.noise(x, y, 0.3) * 0.0036;
			const rim = bent(deep, half, bx, by) + 26 * rough.noise(x, y, 0.4);
			one![at] = clamp((rim - RIM.least) / RIM.span);
			two![at] =
				sheet[0]!.noise(x, y, 0.4) * 0.6 +
				sheet[1]!.noise(x, y, 0.4) * 0.32 +
				sheet[2]!.noise(x, y, 0.4) * 0.16 +
				sheet[3]!.noise(x, y, 0.4) * 0.07;
			three![at] = hills.noise(x, y, 0.4) * 0.45 + bumps.noise(x, y, 0.4) * 0.55;
			old[at] = smooth(0.12, 0.88, bent(age, half, bx, by));
		}
	const maps = [one!, even(two!), even(three!), old];
	const out = new Uint8Array(size * size * 4);
	for (let i = 0; i < size * size; i++)
		for (let c = 0; c < 4; c++) out[i * 4 + c] = Math.round(maps[c]![i]! * 255);
	return out;
}
