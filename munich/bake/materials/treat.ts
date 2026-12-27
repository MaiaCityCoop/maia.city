// Turns the four maps of a source into the numbers a Munich surface is held to.
import type { Look } from '../../engine/materials/names';
import { SIDE } from '../../engine/materials/names';
import {
	between,
	blur,
	brightness,
	fit,
	leanOf,
	lightOf,
	make,
	means,
	read,
	wrap,
	type Picture
} from './picture';
import type { Recipe } from './recipes';
import { fetchMap, type SourceName } from './sources';

/** A surface as numbers: colour as light, lean right and up, roughness and height 0 to 1. */
export type Skin = { colour: Picture; lean: Picture; rough: Picture; height: Picture };

export async function raw(from: SourceName): Promise<Skin> {
	const [colour, normal, rough, height] = await Promise.all(
		(['colour', 'normal', 'rough', 'height'] as const).map((m) => fetchMap(from, m))
	);
	const lean = fit(read(normal!, 2, false), SIDE);
	lean.v.forEach((v, i) => (lean.v[i] = v * 2 - 1));
	return {
		colour: fit(read(colour!, 3, true), SIDE),
		lean,
		rough: fit(read(rough!, 1, false), SIDE),
		height: fit(read(height!, 1, false), SIDE)
	};
}

/** Turns only the bumps' directions by a quarter, the picture stays. */
export function righted(lean: Picture): Picture {
	const v = lean.v.map((_, i) => (i % 2 ? lean.v[i - 1]! : -lean.v[i + 1]!));
	return { ...lean, v };
}

/** A quarter turn to the left, bumps and all. */
export function turned(s: Skin): Skin {
	const turn = (p: Picture) =>
		make(p.side, p.of, (x, y, out) => {
			for (let c = 0; c < p.of; c++) out[c] = p.v[(x * p.side + p.side - 1 - y) * p.of + c]!;
		});
	return {
		colour: turn(s.colour),
		lean: righted(turn(s.lean)),
		rough: turn(s.rough),
		height: turn(s.height)
	};
}

/** Moves joints onto an even grid: joint i of n ends up at i/n, what lies between is stretched. */
export function levelled(s: Skin, joints: readonly number[], across: boolean): Skin {
	const n = joints.length;
	const wasAt = Array.from({ length: SIDE }, (_, to) => {
		const course = (to / SIDE) * n;
		const i = Math.floor(course);
		const [from, long] = [joints[i]!, wrap(joints[(i + 1) % n]! - joints[i]!, 1) || 1];
		return (from + long * (course - i)) * SIDE;
	});
	const move = (p: Picture) =>
		make(p.side, p.of, (x, y, out) => {
			for (let c = 0; c < p.of; c++)
				out[c] = across ? between(p, wasAt[x]!, y, c) : between(p, x, wasAt[y]!, c);
		});
	return {
		colour: move(s.colour),
		lean: move(s.lean),
		rough: move(s.rough),
		height: move(s.height)
	};
}

/** Divides the slow changes of light and tint out of a photograph. */
export function evened(p: Picture, amount: number, over = 0.11): Picture {
	const slow = blur(p, Math.round(p.side * over));
	const mean = means(p);
	return {
		...p,
		v: p.v.map((v, i) => v * (mean[i % p.of]! / Math.max(1e-4, slow.v[i]!)) ** amount)
	};
}

/** Weakens or strengthens colours and light against dark, round the average. */
function graded(p: Picture, hues: number, contrast: number): Picture {
	const mean = means(p) as [number, number, number];
	const middle = brightness(...mean);
	const v = new Float32Array(p.v.length);
	for (let i = 0; i < v.length; i += 3) {
		// Hue is measured against the average, so a cast over the whole photo falls away.
		const part = [0, 1, 2].map((c) => p.v[i + c]! / mean[c]!);
		const light = brightness(p.v[i]!, p.v[i + 1]!, p.v[i + 2]!) / middle;
		const wanted = light ** contrast;
		for (let c = 0; c < 3; c++)
			v[i + c] = middle * wanted * Math.max(0, 1 + (part[c]! / Math.max(1e-3, light) - 1) * hues);
	}
	return { ...p, v };
}

/** Strengthens every colour against grey until the average has the wanted tint, so that what is grey
 * in the photo stays grey. */
function saturated(p: Picture, hex: number): Picture {
	const aim = lightOf(hex);
	const tint = (c: readonly number[]) => (c[0]! - c[2]!) / (c[0]! + c[1]! + c[2]!);
	const strong = (k: number): Picture => {
		const v = new Float32Array(p.v.length);
		for (let i = 0; i < v.length; i += 3) {
			const grey = brightness(p.v[i]!, p.v[i + 1]!, p.v[i + 2]!);
			for (let c = 0; c < 3; c++) v[i + c] = Math.max(0, grey + (p.v[i + c]! - grey) * k);
		}
		return { ...p, v };
	};
	let [low, high] = [0.2, 3];
	for (let i = 0; i < 12; i++) {
		const k = (low + high) / 2;
		if (tint(means(strong(k))) < tint(aim)) low = k;
		else high = k;
	}
	return strong(low);
}

const mixed = (a: Picture, b: Picture, t: number): Picture => ({
	...a,
	v: a.v.map((v, i) => v * (1 - t) + b.v[i]! * t)
});

/** Brings the average to the wanted colour; the brightest spots bend instead of burning out. */
export function brought(p: Picture, hex: number): Picture {
	const aim = lightOf(hex);
	const gain = means(p).map((m, c) => aim[c]! / m);
	const bend = (x: number) => (x < 0.8 ? x : 0.8 + 0.2 * (1 - Math.exp((0.8 - x) / 0.2)));
	let out = p;
	for (let i = 0; i < 8; i++) {
		out = { ...p, v: p.v.map((v, j) => bend(v * gain[j % 3]!)) };
		means(out).forEach((m, c) => (gain[c]! *= aim[c]! / m));
	}
	return out;
}

/** Stretches a height map over the whole range, leaving out the few extreme spots. */
export function stretched(p: Picture): Picture {
	const sorted = Float32Array.from(p.v).sort();
	const [low, high] = [0.005, 0.995].map((q) => sorted[Math.floor(q * sorted.length)]!);
	const span = Math.max(1e-4, high! - low!);
	return { ...p, v: p.v.map((v) => Math.min(1, Math.max(0, (v - low!) / span))) };
}

function grained(s: Skin, deep: number, metres: number): Picture {
	const height = blur(stretched(s.height), 1);
	const lean = leanOf({ ...height, v: height.v.map((v) => v * deep) }, metres);
	return { ...lean, v: lean.v.map((v, i) => v + s.lean.v[i]!) };
}

export function treated(s: Skin, r: Recipe, look: Look): Skin {
	const { even = 0.7, hues = 1, contrast = 1, bumps = 1, shine = 1 } = r;
	const rough = means(s.rough)[0]!;
	// Some scans lay a little askew; the wall itself must not lean.
	const lean = r.grain ? grained(s, r.grain, look.metres) : s.lean;
	const askew = means(lean);
	const photo = r.joints ? mixed(s.colour, saturated(s.colour, look.colour), r.joints) : s.colour;
	return {
		colour: brought(graded(evened(photo, even, r.over), hues, contrast), look.colour),
		lean: {
			...lean,
			v: lean.v.map((v, i) => Math.max(-0.98, Math.min(0.98, (v - askew[i % 2]!) * bumps)))
		},
		rough: {
			...s.rough,
			v: s.rough.v.map((v) => Math.min(1, Math.max(0.04, look.rough + (v - rough) * shine)))
		},
		height: stretched(s.height)
	};
}
