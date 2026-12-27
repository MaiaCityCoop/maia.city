// Steps and cases: that no two steps are the same wave, that a shoe keeps its voice and plays no tune
// in a church, and that a street full of people does not rattle with cases.
import { expect, test } from 'bun:test';
import { aloneAt } from '../alone';
import { nearest } from '../asks/people';
import { fft } from '../fft';
import { pitches } from '../measure';
import { render } from '../render';
import { SHOES } from '../rows';
import { SCENES } from '../scenes';
import type { Source } from '../sources';

const RATE = 48000;
const LONG = 120_000;

/** Samples at which a step begins: whatever rises out of the quiet between two of them. */
function stepsIn(wave: Float32Array, apart: number): number[] {
	const [found, window]: [number[], number] = [[], 240];
	const heights: number[] = [];
	for (let i = 0; i + window < wave.length; i += window)
		heights.push(wave.subarray(i, i + window).reduce((sum, x) => sum + Math.abs(x), 0));
	const loud = [...heights].sort((a, b) => b - a)[Math.floor(heights.length * 0.01)]!;
	for (let i = 1; i < heights.length; i++)
		if (heights[i]! > loud * 0.25) {
			found.push((i - 1) * window);
			i += Math.round((apart * RATE) / window);
		}
	return found;
}

/** The best fit of two waves, wherever one is laid over the other: 1 is the same wave. */
function likeness(a: Float32Array, b: Float32Array): number {
	const n = 32768;
	const spectrum = (wave: Float32Array) => {
		const [re, im] = [new Float64Array(n), new Float64Array(n)];
		re.set(wave);
		fft(re, im);
		return [re, im] as const;
	};
	const [[ar, ai], [br, bi]] = [spectrum(a), spectrum(b)];
	const re = ar.map((x, i) => x * br[i]! + ai[i]! * bi[i]!);
	const im = ar.map((x, i) => x * bi[i]! - ai[i]! * br[i]!);
	fft(re, im);
	const power = (wave: Float32Array) => wave.reduce((sum, x) => sum + x * x, 0);
	return (
		re.reduce((most, x) => Math.max(most, Math.abs(x)), 0) / n / Math.sqrt(power(a) * power(b))
	);
}

test.each(SHOES.map((shoe, i) => [shoe, i] as const))(
	'no step in %s is the wave of another one',
	(_shoe, shoe) => {
		const { left } = render(
			aloneAt('step', () => ({ c: shoe }), 5),
			{ seconds: 5, rate: RATE, echo: false, bent: false }
		);
		const cuts = stepsIn(left, 0.3)
			.filter((at) => at + 12000 < left.length)
			.map((at) => left.slice(at, at + 12000));
		expect(cuts.length).toBeGreaterThan(6);
		const all = cuts.flatMap((a, i) => cuts.slice(i + 1).map((b) => likeness(a, b)));
		all.sort((a, b) => a - b);
		expect(all[all.length >> 1]!).toBeLessThan(0.7);
	},
	LONG
);

test(
	'heels in a cathedral click; they play no tune',
	() => {
		const { left } = render(SCENES.cathedral!, { from: 1, seconds: 8, rate: RATE });
		const tones = stepsIn(left, 0.45).flatMap((at) => {
			const tail = left.subarray(at + 2400, at + 14400);
			if (tail.length < 12000) return [];
			const { power, step } = pitches(tail, RATE);
			const band = [...power.keys()].filter((i) => i * step > 2200 && i * step < 4200);
			const around = (i: number, wide: number) =>
				power.slice(i - Math.round(wide / step), i + Math.round(wide / step) + 1);
			const sum = (list: Float64Array) => list.reduce((a, b) => a + b, 0);
			const note = band.reduce((best, i) =>
				sum(around(i, 40)) > sum(around(best, 40)) ? i : best
			);
			const share = sum(around(note, 30)) / sum(power.slice(band[0], band.at(-1)! + 1));
			// A tone holds a fourth and more of all there is; a tenth is a rush without a note.
			return share > 0.2 ? [note * step] : [];
		});
		const apart = tones.length ? 12 * Math.log2(Math.max(...tones) / Math.min(...tones)) : 0;
		expect(apart).toBeLessThan(1);
	},
	LONG
);

test('of eleven cases one hears the two nearest, and none breaks off when another overtakes it', () => {
	const said = (metres: number[]) => {
		const list: Source[] = [];
		const cases = metres.map((far, id) => {
			const source: Source = { kind: 'case', id, x: far, y: 0, z: 0, louder: 0 };
			return { far, source };
		});
		nearest(cases, (source) => list.push(source));
		return list;
	};
	const many = said([9, 14, 3, 22, 6, 18, 11, 24, 16, 20, 13]);
	expect(many.map((s) => s.id)).toEqual([2, 4]);
	expect(many[0]!.louder).toBe(0);
	// Where the second and the third change places, both are as good as silent.
	expect(said([3, 6, 6.01])[1]!.louder).toBeLessThan(-25);
	expect(said([3, 6])[1]!.louder).toBe(0);
});
