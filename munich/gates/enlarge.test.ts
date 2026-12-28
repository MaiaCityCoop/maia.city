// What a phone shows where it has only one frame to go by (render/enlarge.ts), held against edges
// whose true shape is known. The shader's own lines are run here: they hold nothing but plain
// numbers, so they are JavaScript but for the words in front of them.
import { expect, test } from 'bun:test';
import { TAPS, WEIGH } from '../engine/render/enlarge';

type Weigh = (fx: number, fy: number, y: number[], w: number[]) => void;
const weigh = new Function(`
	const { sqrt, max, min } = Math;
	const mix = (a, b, t) => a + (b - a) * t;
	${WEIGH.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
		.replace(/\((float|void)[^{]*\{/, (head) => head.replace(/(?:out )?float |\[12\]/g, ''))
		.replace(/\bvoid /, 'function ')
		.replace(/\bfloat /g, 'let ')}
	return weigh;`)() as Weigh;

type Grey = { w: number; h: number; at: (x: number, y: number) => number };
const grey = (w: number, h: number, of: (x: number, y: number) => number): Grey => {
	const all = Float64Array.from({ length: w * h }, (_, i) => of(i % w, Math.floor(i / w)));
	const inside = (n: number, most: number) => Math.min(Math.max(n, 0), most - 1);
	return { w, h, at: (x, y) => all[inside(y, h) * w + inside(x, w)]! };
};

/** What the shader does around those lines: twelve pixels, their weights, the range of the four. */
function enlarged(from: Grey, x: number, y: number): number {
	const [px, py] = [Math.floor(x), Math.floor(y)];
	const taps = TAPS.map(([i, j]) => from.at(px + i, py + j));
	const w: number[] = [];
	weigh(x - px, y - py, taps, w);
	const sum = taps.reduce((s, t, i) => s + t * w[i]!, 0) / w.reduce((a, b) => a + b);
	const four = [0, 1, 2, 3].map((k) => from.at(px + (k & 1), py + (k >> 1)));
	return Math.min(Math.max(sum, Math.min(...four)), Math.max(...four));
}
/** What the browser does with a picture that is too small. */
function stretched(from: Grey, x: number, y: number): number {
	const [px, py] = [Math.floor(x), Math.floor(y)];
	const [fx, fy] = [x - px, y - py];
	const row = (j: number) => from.at(px, j) * (1 - fx) + from.at(px + 1, j) * fx;
	return row(py) * (1 - fy) + row(py + 1) * fy;
}
type Way = typeof enlarged;
/** A picture `by` times as large. */
const larger = (from: Grey, by: number, way: Way) =>
	grey(Math.round(from.w * by), Math.round(from.h * by), (x, y) =>
		way(from, (x + 0.5) / by - 0.5, (y + 0.5) / by - 0.5)
	);
const both = (from: Grey, by: number) => [larger(from, by, enlarged), larger(from, by, stretched)];

/** Dark below a line through the middle, light above, drawn with two looks at each pixel as a phone
 * draws it: so its steps are there to be seen. */
const LOOKS = [
	[-0.25, -0.25],
	[0.25, 0.25]
] as const;
const slanted = (size: number, slope: number, [dark, light] = [0.2, 0.8]) =>
	grey(size, size, (x, y) => {
		const over = LOOKS.filter(([i, j]) => y + j - size / 2 > (x + i - size / 2) * slope).length;
		return dark! + ((light! - dark!) * over) / LOOKS.length;
	});

const BY = [1.18, 1.5, 2] as const;
const SLOPES = [0, 0.13, 0.31, 0.6, 1] as const;

test('every number in it is one a card takes for a fraction', () => {
	// A whole number without a point is another kind of number to a card, and stops the whole step.
	const bare = WEIGH.replace(/\[\d+\]|\/\/.*$|\d+e-\d+/gm, '').match(
		/(?<![\w.])\d+(?![\d.]*\.)(?![\w.])/g
	);
	expect(bare).toBeNull();
});

test('it looks at twelve pixels, and at one place of the picture it finds that very place', () => {
	expect(TAPS.length).toBe(12);
	expect(new Set(TAPS.map(String)).size).toBe(12);
	const ramp = grey(12, 12, (x, y) => 0.1 + 0.03 * x + 0.02 * y);
	for (const [x, y] of [
		[5, 5],
		[5.5, 5],
		[5.25, 6.75],
		[6.9, 4.1]
	] as const)
		expect(enlarged(ramp, x, y)).toBeCloseTo(0.1 + 0.03 * x + 0.02 * y, 2);
});

test('a plain colour stays that colour, to less than a tenth of a step of a screen', () => {
	for (const shade of [0, 0.004, 0.37, 1]) {
		const plain = grey(9, 9, () => shade);
		for (const by of BY) {
			const large = larger(plain, by, enlarged);
			for (let i = 0; i < large.w * large.h; i++)
				expect(Math.abs(large.at(i % large.w, Math.floor(i / large.w)) - shade)).toBeLessThan(4e-4);
		}
	}
});

test('nothing gets lighter or darker than the pixels around it: no rim along a roof', () => {
	let seed = 7;
	const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const noise = grey(16, 16, dice);
	const roof = slanted(16, 0.31, [0.1, 0.95]);
	for (const from of [noise, roof])
		for (const by of BY) {
			const large = larger(from, by, enlarged);
			for (let y = 0; y < large.h; y++)
				for (let x = 0; x < large.w; x++) {
					const [px, py] = [Math.floor((x + 0.5) / by - 0.5), Math.floor((y + 0.5) / by - 0.5)];
					const four = [0, 1, 2, 3].map((k) => from.at(px + (k & 1), py + (k >> 1)));
					expect(large.at(x, y)).toBeGreaterThanOrEqual(Math.min(...four));
					expect(large.at(x, y)).toBeLessThanOrEqual(Math.max(...four));
				}
		}
});

/** Pixels a column needs from a tenth of the way to nine tenths, and where its middle lies. */
function crossing(of: Grey, x: number, [dark, light] = [0.2, 0.8]) {
	const reach = (share: number) => {
		const level = dark! + (light! - dark!) * share;
		for (let y = 1; y < of.h; y++) {
			const [a, b] = [of.at(x, y - 1), of.at(x, y)];
			if (a < level && b >= level) return y - 1 + (level - a) / (b - a);
		}
		return Number.NaN;
	};
	return { wide: reach(0.9) - reach(0.1), middle: reach(0.5) };
}
/** Over the middle columns: how wide the edge is, and how far it strays from its straight line. */
function edgeOf(of: Grey, slope: number, by: number) {
	// The line runs through the middle of the drawn pixel right of the middle.
	const middle = of.w / 2 + by / 2;
	const [from, to] = [Math.round(of.w * 0.25), Math.round(of.w * 0.75)];
	let [wide, off, n] = [0, 0, 0];
	for (let x = from; x < to; x++, n++) {
		const it = crossing(of, x);
		wide += it.wide / by;
		const line = (x + 0.5 - middle) * slope + middle - 0.5;
		off += ((it.middle - line) / by) ** 2;
	}
	return { wide: wide / n, off: Math.sqrt(off / n) };
}

test('a slanted edge is no wider than the browser makes it, and its steps are smaller', () => {
	for (const by of BY)
		for (const slope of SLOPES) {
			const [ours, theirs] = both(slanted(40, slope), by).map((it) => edgeOf(it, slope, by));
			const what = `${by} times, slope ${slope}`;
			expect(`${what}: ${ours!.wide <= theirs!.wide + 1e-6}`).toBe(`${what}: true`);
			// A level edge has no steps, and at 45 degrees both find the line.
			if (slope > 0 && slope < 1)
				expect(`${what}: ${ours!.off < theirs!.off}`).toBe(`${what}: true`);
		}
});

test('a wire one pixel wide stays a wire: brighter against the dark than the browser leaves it', () => {
	const wire = grey(40, 40, (x, y) => {
		const off = Math.abs(y - 20 - (x - 20) * 0.2);
		return 0.15 + 0.6 * Math.max(1 - off, 0);
	});
	const peak = (of: Grey) => {
		let sum = 0;
		for (let x = of.w >> 2; x < (of.w * 3) >> 2; x++)
			sum += Math.max(...Array.from({ length: of.h }, (_, y) => of.at(x, y)));
		return sum / (of.w >> 1);
	};
	for (const by of BY) {
		const [ours, theirs] = both(wire, by).map(peak);
		expect(ours).toBeGreaterThan(theirs!);
	}
});

test('it has no side it likes better: a turned or mirrored picture comes out turned or mirrored', () => {
	const size = 15;
	const from = slanted(size, 0.37);
	const turns: ((x: number, y: number) => [number, number])[] = [
		(x, y) => [y, x],
		(x, y) => [size - 1 - x, y],
		(x, y) => [x, size - 1 - y]
	];
	for (const turn of turns) {
		const turned = grey(size, size, (x, y) => from.at(...turn(x, y)));
		for (const [x, y] of [
			[7.3, 6.8],
			[6.1, 7.4],
			[8.75, 7.9]
		] as const)
			expect(enlarged(turned, x, y)).toBeCloseTo(enlarged(from, ...turn(x, y)), 10);
	}
});
