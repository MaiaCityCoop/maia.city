// The numbers a surface is told by, the same for a photograph and for a grown one: how light it is
// and how that spreads, how much changes at which size, which way it runs, whether it repeats, and
// how its shine and its bumps go with it. Everything is measured on the bytes the city loads.
import type { Level } from '../../../engine/materials/squeeze';

export type Numbers = {
	/** Average colour in the eye's scale. */
	colour: string;
	/** Lightness, 0 to 255: the 1st, 5th, 25th, 50th, 75th, 95th and 99th of a hundred texels. */
	light: number[];
	/** How much changes at which size: steps of lightness between blocks of 1, 2, 4 … texels. */
	bands: number[];
	/** How far colours spread: red against green, yellow against blue. */
	hues: [number, number];
	/** Dark holes in a light ground are below 0, bright grains on a dark one above: fine and coarse. */
	skew: [number, number];
	/** Share of the change that lies across, 0.5 without a direction: at 1, 4 and 16 texels. */
	across: number[];
	/** Spread of roughness, and how closely it follows lightness: -1 to 1. */
	shine: [spread: number, follows: number];
	/** Steepness of the bumps between blocks of 1, 2, 4 … texels. */
	bumps: number[];
	/** Metres to where the picture is most like itself again, and how alike: across, then down. */
	again: [metres: number, alike: number][];
};

const round = (v: number, digits = 2) => Number(v.toFixed(digits));
type Plane = { side: number; v: Float32Array };

const halve = ({ side, v }: Plane): Plane => {
	const half = side / 2;
	const out = new Float32Array(half * half);
	for (let y = 0; y < half; y++)
		for (let x = 0; x < half; x++) {
			const i = y * 2 * side + x * 2;
			out[y * half + x] = (v[i]! + v[i + 1]! + v[i + side]! + v[i + side + 1]!) / 4;
		}
	return { side: half, v: out };
};
const mean = (v: Float32Array) => v.reduce((a, b) => a + b, 0) / v.length;
const moment = (v: Float32Array, power: number, m = mean(v)) =>
	v.reduce((a, b) => a + (b - m) ** power, 0) / v.length;

/** The picture at half the size again and again, the full one first. */
function sizes(plane: Plane): Plane[] {
	const out = [plane];
	while (out.at(-1)!.side > 1) out.push(halve(out.at(-1)!));
	return out;
}
/** What is lost with every halving adds up to the whole spread, so no size is counted twice. */
const bandsOf = (all: Plane[]) => {
	const spread = all.map((p) => moment(p.v, 2));
	return spread.slice(0, -1).map((s, i) => Math.sqrt(Math.max(0, s - spread[i + 1]!)));
};

function acrossOf({ side, v }: Plane): number {
	let [dx, dy] = [0, 0];
	for (let y = 0; y < side; y++)
		for (let x = 0; x < side; x++) {
			const here = v[y * side + x]!;
			dx += (v[y * side + ((x + 1) % side)]! - here) ** 2;
			dy += (v[((y + 1) % side) * side + x]! - here) ** 2;
		}
	return dx / Math.max(1e-9, dx + dy);
}

/** Lays the picture over itself, moved step by step, and finds where it fits best again. */
function againOf({ side, v }: Plane, metres: number, across: boolean): [number, number] {
	const m = mean(v);
	const all = moment(v, 2, m) * v.length;
	const alike = Array.from({ length: side / 2 + 1 }, (_, by) => {
		let sum = 0;
		for (let y = 0; y < side; y++)
			for (let x = 0; x < side; x++) {
				const [tx, ty] = across ? [(x + by) % side, y] : [x, (y + by) % side];
				sum += (v[y * side + x]! - m) * (v[ty * side + tx]! - m);
			}
		return sum / all;
	});
	// Close by everything is like itself; a repeat only counts after the first valley. A wobble on the
	// way down is no valley: likeness first has to fall to 1/e, where nearness is said to end.
	let start = 1;
	while (start < side / 2 && alike[start]! > Math.exp(-1)) start++;
	while (start < side / 2 && alike[start + 1]! < alike[start]!) start++;
	let best = start;
	for (let i = start; i <= side / 2; i++) if (alike[i]! > alike[best]!) best = i;
	return [round((best / side) * metres, 3), round(alike[best]!)];
}

const plane = (side: number, at: (i: number) => number): Plane => ({
	side,
	v: Float32Array.from({ length: side * side }, (_, i) => at(i))
});

export function measured({ side, photo, lean }: Level, metres: number): Numbers {
	const rgb = (i: number, c: number) => photo[i * 4 + c]!;
	const grey = plane(side, (i) => 0.2126 * rgb(i, 0) + 0.7152 * rgb(i, 1) + 0.0722 * rgb(i, 2));
	const shine = plane(side, (i) => rgb(i, 3));
	const all = sizes(grey);
	const sorted = grey.v.slice().sort();
	const [ml, ms] = [mean(grey.v), mean(shine.v)];
	const [sl, ss] = [grey.v, shine.v].map((v) => Math.sqrt(moment(v, 2))) as [number, number];
	const follows = grey.v.reduce((a, v, i) => a + (v - ml) * (shine.v[i]! - ms), 0) / grey.v.length;
	const skewOf = ({ v }: Plane) => moment(v, 3) / Math.max(1e-6, moment(v, 2)) ** 1.5;
	const slopes = [0, 1].map((c) =>
		bandsOf(sizes(plane(side, (i) => lean[i * 4 + c]! / 127.5 - 1)))
	);
	const small = all.find((p) => p.side === 256)!;
	const average = [0, 1, 2].map((c) => Math.round(mean(plane(side, (i) => rgb(i, c)).v)));
	const spread = (at: (i: number) => number) => round(Math.sqrt(moment(plane(side, at).v, 2)));
	return {
		colour: `#${average.map((v) => v.toString(16).padStart(2, '0')).join('')}`,
		light: [0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99].map((q) =>
			round(sorted[Math.floor(q * (sorted.length - 1))]!, 0)
		),
		bands: bandsOf(all).map((b) => round(b)),
		hues: [
			spread((i) => rgb(i, 0) - rgb(i, 1)),
			spread((i) => (rgb(i, 0) + rgb(i, 1)) / 2 - rgb(i, 2))
		],
		skew: [round(skewOf(all[0]!)), round(skewOf(all[3]!))],
		across: [0, 2, 4].map((k) => round(acrossOf(all[k]!))),
		shine: [round(ss), round(ss > 0.5 ? follows / (sl * ss) : 0)],
		bumps: slopes[0]!.map((v, k) => round(Math.hypot(v, slopes[1]![k]!) / Math.SQRT2, 3)),
		again: [true, false].map((a) => againOf(small, metres, a))
	};
}
