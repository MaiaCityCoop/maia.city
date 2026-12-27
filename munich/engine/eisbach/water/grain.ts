// What white water is made of, grown once when the place opens: two pictures that repeat without a
// seam. The first holds matter: lumps like a cauliflower, a lace of torn strings, and the grain of
// bubbles. The second holds how things lean: ripples of running water, and the lumps themselves.
// Everything has been stirred by one field of eddies first, because that is how water draws foam.
import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';

export const SIDE = 512;
/** Slopes are kept in a byte each: 255 stands for this much. */
export const STEEPEST = 4;
const TURN = Math.PI * 2;
const dice = (i: number, j: number, salt: number): number => {
	const v = Math.sin(i * 127.1 + j * 311.7 + salt * 74.7) * 43758.5453;
	return v - Math.floor(v);
};

/** Reads a square of numbers between its points, without an end on any side. */
function reader(field: Float32Array, side: number): (u: number, v: number) => number {
	return (u, v) => {
		const x = (u - Math.floor(u)) * side;
		const y = (v - Math.floor(v)) * side;
		const i = Math.floor(x) % side;
		const row = (Math.floor(y) % side) * side;
		const a = x - Math.floor(x);
		const b = y - Math.floor(y);
		const right = (i + 1) % side;
		const down = (row + side) % (side * side);
		const top = field[row + i]! + (field[row + right]! - field[row + i]!) * a;
		const low = field[down + i]! + (field[down + right]! - field[down + i]!) * a;
		return top + (low - top) * b;
	};
}

/** A sum of whole waves per picture, `from` to `to` of them, in every direction. */
function waves(side: number, count: number, from: number, to: number, fall: number, salt: number) {
	const out = new Float32Array(side * side);
	for (let n = 0; n < count; n++) {
		const long = from * (to / from) ** dice(n, 1, salt);
		const way = dice(n, 2, salt) * TURN;
		const [kx, ky] = [Math.round(long * Math.cos(way)), Math.round(long * Math.sin(way))];
		const high = Math.max(Math.hypot(kx, ky), 1) ** -fall;
		const at = dice(n, 3, salt) * TURN;
		// A wave over a square is a product of two rows of numbers, so the sines are few.
		const [cx, sx] = [new Float32Array(side), new Float32Array(side)];
		for (let i = 0; i < side; i++) {
			cx[i] = Math.cos((TURN * kx * i) / side);
			sx[i] = Math.sin((TURN * kx * i) / side);
		}
		for (let j = 0, o = 0; j < side; j++) {
			const [c, s] = [Math.cos((TURN * ky * j) / side + at), Math.sin((TURN * ky * j) / side + at)];
			for (let i = 0; i < side; i++, o++) out[o]! += high * (cx[i]! * c - sx[i]! * s);
		}
	}
	return out;
}

/** Where each point of the picture was before the eddies took hold of it, after few and many steps. */
function stirred(side: number, much: number, steps: readonly number[]): Float32Array[][] {
	const small = 128;
	const field = waves(small, 34, 2, 15, 1.7, 5);
	const at = (i: number, j: number) => field[(j & 127) * small + (i & 127)]!;
	const [vx, vy] = [new Float32Array(small * small), new Float32Array(small * small)];
	for (let j = 0, o = 0; j < small; j++)
		for (let i = 0; i < small; i++, o++) {
			vx[o] = (at(i, j + 1) - at(i, j - 1)) * much;
			vy[o] = (at(i - 1, j) - at(i + 1, j)) * much;
		}
	const [goX, goY] = [reader(vx, small), reader(vy, small)];
	// The way is worked out for every fourth point and is smooth between them.
	const half = side / 2;
	const [byX, byY] = [new Float32Array(half * half), new Float32Array(half * half)];
	let done = 0;
	return steps.map((until) => {
		for (let j = 0, o = 0; j < half; j++)
			for (let i = 0; i < half; i++, o++) {
				let u = i / half + byX[o]!;
				let v = j / half + byY[o]!;
				for (let k = done; k < until; k++) {
					const x = goX(u, v);
					v += goY(u, v);
					u += x;
				}
				byX[o] = u - i / half;
				byY[o] = v - j / half;
			}
		done = until;
		return [byX, byY].map((by, way) => {
			const read = reader(by, half);
			const out = new Float32Array(side * side);
			for (let j = 0, o = 0; j < side; j++)
				for (let i = 0; i < side; i++, o++)
					out[o] = read(i / side, j / side) + (way ? j : i) / side;
			return out;
		});
	});
}

/** Tells for a point how near the two nearest of n x n scattered middles are, in cells. */
export function cells(n: number, salt: number): (u: number, v: number, out: Float32Array) => void {
	const m = n + 2;
	const mid = new Float32Array(m * m * 2);
	for (let b = 0; b < m; b++)
		for (let a = 0; a < m; a++) {
			const [i, j] = [(a - 1 + n) % n, (b - 1 + n) % n];
			mid[(b * m + a) * 2] = a - 1 + 0.08 + 0.84 * dice(i, j, n + salt);
			mid[(b * m + a) * 2 + 1] = b - 1 + 0.08 + 0.84 * dice(i, j, n + salt + 1);
		}
	return (u, v, out) => {
		const x = (u - Math.floor(u)) * n;
		const y = (v - Math.floor(v)) * n;
		const at = Math.min(Math.floor(y), n - 1) * m + Math.min(Math.floor(x), n - 1);
		let first = 9;
		let second = 9;
		for (let j = 0; j < 3; j++)
			for (let i = 0; i < 3; i++) {
				const o = (at + j * m + i) * 2;
				const dx = mid[o]! - x;
				const dy = mid[o + 1]! - y;
				const off = dx * dx + dy * dy;
				if (off < first) {
					second = first;
					first = off;
				} else if (off < second) second = off;
			}
		out[0] = Math.sqrt(first);
		out[1] = Math.sqrt(second);
	};
}

/** Spreads values evenly over 0..1, so that "all above 0.7" is always three tenths. */
export function even(value: Float32Array): Float32Array {
	const STEPS = 8192;
	let [low, high] = [Infinity, -Infinity];
	for (const v of value) {
		low = Math.min(low, v);
		high = Math.max(high, v);
	}
	const step = (v: number) => Math.min(Math.floor(((v - low) / (high - low)) * STEPS), STEPS - 1);
	const below = new Uint32Array(STEPS + 1);
	for (const v of value) below[step(v) + 1]!++;
	for (let k = 1; k <= STEPS; k++) below[k]! += below[k - 1]!;
	return value.map((v) => (below[step(v)]! + below[step(v) + 1]!) / (2 * value.length));
}

/** Lumps on lumps with sharp valleys between them, 0..1 and evenly spread. */
function lumps(side: number, atX: Float32Array, atY: Float32Array): Float32Array {
	const sizes = [4, 9, 19, 41, 87].map((n) => cells(n, 11));
	const near = new Float32Array(2);
	const out = new Float32Array(side * side);
	for (let o = 0; o < out.length; o++) {
		let [sum, high] = [0, 1];
		for (const cell of sizes) {
			cell(atX[o]!, atY[o]!, near);
			sum += high * Math.sqrt(Math.max(1 - near[0]! * near[0]! * 0.95, 0));
			high *= 0.56;
		}
		out[o] = sum;
	}
	return even(out);
}

/** Strings of foam: the seams between bubbles, drawn out by the eddies, thick here and thin there. */
function lace(side: number, atX: Float32Array, atY: Float32Array): Float32Array {
	const sizes = [5, 12, 27, 63].map((n) => cells(n, 37));
	const patches = reader(waves(64, 12, 1, 4, 0.6, 9), 64);
	const near = new Float32Array(2);
	const out = new Float32Array(side * side);
	const share = [0.42, 0.34, 0.26, 0.17];
	for (let o = 0; o < out.length; o++) {
		let sum = 0;
		for (let k = 0; k < sizes.length; k++) {
			sizes[k]!(atX[o]!, atY[o]!, near);
			sum += share[k]! * (1 - Math.min((near[1]! - near[0]!) * 1.7, 1)) ** 1.5;
		}
		out[o] = sum + 0.05 * patches(atX[o]!, atY[o]!);
	}
	return even(out);
}

/** How a field leans along both ways, for a picture that spans `span` of its own heights. */
function leans(field: Float32Array, side: number, scale: number): [Float32Array, Float32Array] {
	const [x, y] = [new Float32Array(field.length), new Float32Array(field.length)];
	for (let j = 0, o = 0; j < side; j++)
		for (let i = 0; i < side; i++, o++) {
			const row = j * side;
			x[o] = (field[row + ((i + 1) % side)]! - field[row + ((i + side - 1) % side)]!) * scale;
			y[o] =
				(field[((j + 1) % side) * side + i]! - field[((j + side - 1) % side) * side + i]!) * scale;
		}
	return [x, y];
}

/** Brings the mean of the squares to one. */
function unit(...fields: Float32Array[]): void {
	let sum = 0;
	for (const f of fields) for (const v of f) sum += v * v;
	const by = Math.sqrt(fields[0]!.length / sum);
	for (const f of fields) for (let i = 0; i < f.length; i++) f[i]! *= by;
}

/** Ripples of running water: no round rings, but folds that eddies have pushed together. */
function ripples(side: number, atX: Float32Array, atY: Float32Array): Float32Array {
	const [long, short] = [waves(side, 40, 5, 16, 1.0, 21), waves(side, 60, 14, 60, 1.15, 33)];
	const [a, b] = [reader(long, side), reader(short, side)];
	const out = new Float32Array(side * side);
	for (let o = 0; o < out.length; o++) {
		const [u, v] = [atX[o]!, atY[o]!];
		const [p, q] = [a(u, v), b(u, v)];
		// Crests are pinched and troughs are wide.
		out[o] = -Math.abs(p) * 0.9 + p * 0.5 - Math.abs(q) * 0.7 + q * 0.4;
	}
	return out;
}

/** The two sizes of drops that make white water look like sand from near by. */
function specks(atX: Float32Array, atY: Float32Array): Float32Array {
	const near = new Float32Array(2);
	const [drops, dust] = [cells(120, 3), cells(200, 4)];
	return atX.map((u, o) => {
		drops(u, atY[o]!, near);
		const big = 1 - Math.min(near[0]! * 1.5, 1);
		dust(u, atY[o]!, near);
		return 0.55 * big + 0.45 * (1 - Math.min(near[0]! * 1.4, 1));
	});
}

export type Grain = { matter: Uint8Array; lean: Uint8Array };
/**
 * matter: lump, lace, grain, clouds of leaves or foam. lean: ripple along and across, lump along
 * and across. It stops between its steps, so that a page can draw a frame in between.
 */
export function* growing(side = SIDE): Generator<void, Grain> {
	const [mild, far] = stirred(side, 0.012, [5, 16]);
	const [mildX, mildY, farX, farY] = [mild![0]!, mild![1]!, far![0]!, far![1]!];
	yield;
	const lump = lumps(side, mildX, mildY);
	yield;
	const string = lace(side, farX, farY);
	yield;
	const grain = specks(mildX, mildY);
	yield;
	const cloud = even(waves(side, 70, 1, 48, 0.85, 57));
	const ripple = leans(ripples(side, mildX, mildY), side, 1);
	const bend = leans(lump, side, 1);
	unit(...ripple);
	unit(...bend);
	yield;
	const byte = (v: number) => Math.min(Math.max(Math.round(v * 255), 0), 255);
	const matter = new Uint8Array(side * side * 4);
	const lean = new Uint8Array(side * side * 4);
	[lump, string, grain, cloud].forEach((field, c) => {
		for (let o = 0; o < field.length; o++) matter[o * 4 + c] = byte(field[o]!);
	});
	[...ripple, ...bend].forEach((field, c) => {
		for (let o = 0; o < field.length; o++) lean[o * 4 + c] = byte(0.5 + field[o]! / (2 * STEEPEST));
	});
	return { matter, lean };
}

/** The same in one go. */
export function grow(side = SIDE): Grain {
	const work = growing(side);
	let step = work.next();
	while (!step.done) step = work.next();
	return step.value;
}

function texture(data: Uint8Array): DataTexture {
	const t = new DataTexture(data, SIDE, SIDE, RGBAFormat, UnsignedByteType);
	t.wrapS = t.wrapT = RepeatWrapping;
	t.magFilter = LinearFilter;
	t.minFilter = LinearMipmapLinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = 8;
	t.needsUpdate = true;
	return t;
}

export async function grainTextures(): Promise<{ matter: DataTexture; lean: DataTexture }> {
	const work = growing();
	let step = work.next();
	while (!step.done) {
		await new Promise((resolve) => setTimeout(resolve));
		step = work.next();
	}
	return { matter: texture(step.value.matter), lean: texture(step.value.lean) };
}
