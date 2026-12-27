// What a level meter and an analyser would show. Nobody who wrote this could hear it, so every
// sound is held against numbers: loudness, pitches, how fast it dies, how even it is.
import { fft } from './fft';

/** How much less the ear makes of a pitch than of 1000 Hz, as the A curve of level meters. */
export function earCurve(hz: number): number {
	const f = hz * hz;
	const a = (12194 ** 2 * f * f) / ((f + 20.6 ** 2) * (f + 12194 ** 2));
	return (a / Math.sqrt((f + 107.7 ** 2) * (f + 737.9 ** 2))) * 1.2589;
}

/** Strength of every pitch, averaged over the sound; `step` is the hertz between two of them. */
export function pitches(sound: Float32Array, rate: number, size = 8192) {
	const n = Math.min(size, 2 ** Math.floor(Math.log2(sound.length)));
	const out = new Float64Array(n / 2);
	let count = 0;
	for (let from = 0; from + n <= sound.length; from += n / 2, count++) {
		const [re, im] = [new Float64Array(n), new Float64Array(n)];
		for (let i = 0; i < n; i++)
			re[i] = sound[from + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
		fft(re, im);
		for (let i = 0; i < n / 2; i++) out[i]! += re[i]! ** 2 + im[i]! ** 2;
	}
	for (let i = 0; i < n / 2; i++) out[i]! /= Math.max(count, 1) * n * n * 0.1875;
	return { power: out, step: rate / n };
}

/** Decibels as a level meter shows them, A-weighted, for a sound in which 1 is 94 dB. */
export function loudnessOf(sound: Float32Array, rate: number): number {
	const { power, step } = pitches(sound, rate);
	let sum = 0;
	power.forEach((p, i) => {
		if (i) sum += p * earCurve(i * step) ** 2;
	});
	return 94 + 10 * Math.log10(sum + 1e-20);
}

/** The power between each two of these pitches. */
export function bandsOf(sound: Float32Array, rate: number, edges: readonly number[]): number[] {
	const { power, step } = pitches(sound, rate);
	return edges.slice(1).map((to, k) => {
		let sum = 0;
		for (let i = Math.ceil(edges[k]! / step); i < to / step && i < power.length; i++)
			sum += power[i]!;
		return sum;
	});
}

/** The pitch that carries most between two others. */
export function peakOf(sound: Float32Array, rate: number, from: number, to: number): number {
	const { power, step } = pitches(sound, rate, 1 << 17);
	let best = Math.ceil(from / step);
	for (let i = best; i < to / step && i < power.length; i++) if (power[i]! > power[best]!) best = i;
	const [a, b, c] = [power[best - 1] ?? 0, power[best]!, power[best + 1] ?? 0].map(Math.sqrt);
	return (best + (0.5 * (a! - c!)) / (a! - 2 * b! + c! || 1)) * step;
}

/** Mean height of the wave in each stretch of so many seconds. */
export function shape(sound: Float32Array, rate: number, seconds: number): number[] {
	const n = Math.round(seconds * rate);
	return Array.from({ length: Math.floor(sound.length / n) }, (_, k) => {
		let sum = 0;
		for (let i = k * n; i < k * n + n; i++) sum += sound[i]! ** 2;
		return Math.sqrt(sum / n);
	});
}
