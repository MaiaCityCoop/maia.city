// The fast Fourier transform, for the tool that has no browser to do it: it folds a sound with a
// room's echo, and it measures what pitches a sound is made of.

/** In place; the length is a power of two. */
export function fft(re: Float64Array, im: Float64Array, back = false): void {
	const n = re.length;
	for (let i = 1, j = 0; i < n; i++) {
		let bit = n >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i >= j) continue;
		[re[i], re[j]] = [re[j]!, re[i]!];
		[im[i], im[j]] = [im[j]!, im[i]!];
	}
	for (let size = 2; size <= n; size *= 2) {
		const turn = ((back ? 2 : -2) * Math.PI) / size;
		const half = size / 2;
		const [c, s] = [new Float64Array(half), new Float64Array(half)];
		for (let k = 0; k < half; k++) [c[k], s[k]] = [Math.cos(turn * k), Math.sin(turn * k)];
		for (let from = 0; from < n; from += size)
			for (let k = 0; k < half; k++) {
				const [a, b] = [from + k, from + k + half];
				const x = re[b]! * c[k]! - im[b]! * s[k]!;
				const y = re[b]! * s[k]! + im[b]! * c[k]!;
				re[b] = re[a]! - x;
				im[b] = im[a]! - y;
				re[a]! += x;
				im[a]! += y;
			}
	}
	if (back)
		for (let i = 0; i < n; i++) {
			re[i]! /= n;
			im[i]! /= n;
		}
}

/** Folds a sound with an echo and adds the outcome to `out`, louder by `gain`. */
export function fold(sound: Float32Array, echo: Float32Array, out: Float32Array, gain = 1): void {
	let n = 1024;
	while (n < echo.length * 2) n *= 2;
	const step = n - echo.length;
	const [er, ei] = [new Float64Array(n), new Float64Array(n)];
	er.set(echo);
	fft(er, ei);
	for (let from = 0; from < sound.length; from += step) {
		const [re, im] = [new Float64Array(n), new Float64Array(n)];
		re.set(sound.subarray(from, from + step));
		if (!re.some((v) => v !== 0)) continue;
		fft(re, im);
		for (let i = 0; i < n; i++) {
			const [a, b] = [re[i]!, im[i]!];
			re[i] = a * er[i]! - b * ei[i]!;
			im[i] = a * ei[i]! + b * er[i]!;
		}
		fft(re, im, true);
		const last = Math.min(n, out.length - from);
		for (let i = 0; i < last; i++) out[from + i]! += re[i]! * gain;
	}
}
