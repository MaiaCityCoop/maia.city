// The grain of film. A negative has three layers, each with silver of its own; the blue one is the
// fastest and so the coarsest. The picture made here has no weight and no clouds: laid over a
// surface it makes it neither lighter nor darker, only alive. It is grown once, on a ring, and every
// picture of the film takes another piece of it.

/** Pixels along one side of the grown piece. */
export const GRAINS = 256;
/** A grain of ordinary strength in the bytes of the picture. */
export const UNIT = 40;
const N = GRAINS;
const RING = N - 1;

/** Between 0 and 1 by mixing bits: the same two numbers always give the same chance. */
function chance(a: number, b: number): number {
	let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h = Math.imul(h ^ (h >>> 16), 2246822519);
	return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

type Field = Float32Array;

/** Every pixel by chance alone, close to a bell curve. */
function raw(layer: number): Field {
	const out = new Float32Array(N * N);
	for (let i = 0; i < out.length; i++)
		out[i] =
			chance(i, layer * 4) +
			chance(i, layer * 4 + 1) +
			chance(i, layer * 4 + 2) +
			chance(i, layer * 4 + 3) -
			2;
	return out;
}

/** Spreads each pixel over its neighbours with a row of weights, first across and then down. */
function spread(from: Field, weights: readonly number[]): Field {
	const half = (weights.length - 1) / 2;
	let now = from;
	for (const down of [false, true]) {
		const out = new Float32Array(N * N);
		for (let y = 0; y < N; y++)
			for (let x = 0; x < N; x++) {
				let sum = 0;
				for (let k = -half; k <= half; k++) {
					const at = down ? ((y + k) & RING) * N + x : y * N + ((x + k) & RING);
					sum += now[at]! * weights[k + half]!;
				}
				out[y * N + x] = sum;
			}
		now = out;
	}
	return now;
}

const WIDE = Array.from({ length: 13 }, () => 1 / 13);

/** Grains of a size, without the slow light and dark that would crawl over a wall. */
function layer(number: number, weights: readonly number[]): Field {
	const fine = spread(raw(number), weights);
	const slow = spread(fine, WIDE);
	return fine.map((v, i) => v - slow[i]!);
}

function even(field: Field): Field {
	let [sum, square] = [0, 0];
	for (const v of field) sum += v;
	const mean = sum / field.length;
	for (const v of field) square += (v - mean) ** 2;
	const scale = 1 / Math.sqrt(square / field.length);
	return field.map((v) => (v - mean) * scale);
}

/** The grown piece, four bytes a pixel: 128 is none, `UNIT` more or less is an ordinary grain. */
export function grainPicture(): Uint8Array<ArrayBuffer> {
	const all = layer(0, [0.2, 1, 0.2]);
	const own = [
		layer(1, [0.25, 1, 0.25]),
		layer(2, [0.2, 1, 0.2]),
		layer(3, [0.15, 0.7, 1, 0.7, 0.15])
	];
	const mixed = own.map((o) => {
		const [a, b] = [even(all), even(o)];
		return even(a.map((v, i) => 0.82 * v + 0.57 * b[i]!));
	});
	const out = new Uint8Array(N * N * 4);
	for (let i = 0; i < N * N; i++) {
		for (let c = 0; c < 3; c++)
			out[i * 4 + c] = Math.min(Math.max(Math.round(128 + UNIT * mixed[c]![i]!), 0), 255);
		out[i * 4 + 3] = 255;
	}
	return out;
}

const jump = (picture: number, seed: number, axis: number) =>
	Math.floor(chance(picture * 2 + axis, seed) * N);

/**
 * Which piece of the grain a picture takes, in pixels. Two pictures in a row take pieces far apart:
 * near ones would look like dirt that slides over the screen.
 */
export function shiftAt(picture: number, seed: number): [number, number] {
	const [x, y] = [jump(picture, seed, 0), jump(picture, seed, 1)];
	// Even pictures lie in one half of the ring and odd ones in the other, with room between them.
	const half = N / 2;
	return [(x % (half - 32)) + (picture & 1) * half, y];
}
