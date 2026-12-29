// A manifest as the numbers a kernel takes: which materials there are, which parts, and where
// they stand. Plain functions, so a test can hold them without a GPU.
import { linkKey, type Link, type Loaded, type Manifest } from '../../../api/shared';
import { PLACE } from './program';

export type Dial = { label: string; min: number; max: number; step: number; value: number };
export type ProgramData = {
	type: 'grow' | 'step' | 'shade' | 'gate' | 'look' | 'say';
	params: Record<string, Dial>;
	parts: string[];
	materials: string[];
	passes?: { file: string; size: number; level: number }[];
};
export type MaterialData = { shader: Link; params: Record<string, number> };
export type AssetData = {
	program: Link;
	seed: number;
	params: Record<string, number>;
	materials: Record<string, MaterialData>;
};
export type StepData = {
	id: string;
	program: Link;
	asset: string;
	place: [number, number, number];
	params: Record<string, number>;
	text: string;
};
export type WorldData = {
	seconds: number;
	sun: { height: number; turn: number; strength: number; warmth: number };
	sky: { strength: number };
	look?: MaterialData;
	floor: MaterialData;
	assets: Record<string, Link>;
	nodes: { id: string; asset: string; parts: string[]; place: [number, number, number] }[];
	steps: StepData[];
};

export const dataOf = <T>(doc: Loaded) => doc.data as T;
export function linked(m: Manifest, link: Link): Loaded {
	const doc = m.docs[linkKey(link)];
	if (!doc) throw new Error(`${link.doc} at ${link.at} is not in this version`);
	return doc;
}

/** Every setting a program names, with the asset's own where it has one. */
export const settings = (program: Loaded, own: Record<string, number>) =>
	Object.fromEntries(
		Object.entries(dataOf<ProgramData>(program).params ?? {})
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([name, dial]) => [name, own[name] ?? dial.value])
	);

/** Under an asset that is looked at alone, which brings no floor of its own. */
export const PLAIN_FLOOR = `fn surface(p: SurfaceIn, k: Params) -> SurfaceOut {
	return SurfaceOut(vec3f(0.62, 0.585, 0.53) * (0.97 + 0.06 * noise(p.world * 9.0)), 0.85, 0.0, 0.0, p.normal);
}`;
export const STUDIO = {
	sun: { height: 44, turn: 38, strength: 3.4, warmth: 0.35 },
	sky: { strength: 0.95 }
};

/** A part's extent: how far it goes to each side of its zero, up, and down. */
export type Box = { wide: number; top: number; low: number };
export function boxOf(corners: Float32Array): Box {
	const box = { wide: 0, top: Number.NEGATIVE_INFINITY, low: Number.POSITIVE_INFINITY };
	for (let i = 0; i < corners.length; i += 8) {
		box.wide = Math.max(box.wide, Math.abs(corners[i]), Math.abs(corners[i + 2]));
		box.top = Math.max(box.top, corners[i + 1]);
		box.low = Math.min(box.low, corners[i + 1]);
	}
	return box;
}

/** Parts beside each other on the floor, each as wide as it is; answers where, and how wide the
 * row is and how high. */
export function row(boxes: readonly Box[]) {
	const GAP = 0.12;
	const width = boxes.reduce((n, b) => n + b.wide * 2 + GAP, -GAP);
	let x = -width / 2;
	const places = boxes.map((b) => {
		const at = [x + b.wide, -b.low, 0];
		x += b.wide * 2 + GAP;
		return at;
	});
	const deep = Math.max(...boxes.map((b) => b.wide * 2));
	return {
		places,
		width: Math.max(width, deep),
		height: Math.max(...boxes.map((b) => b.top - b.low))
	};
}

/** Numbers for names, given out once: the kernel knows parts and materials by number. */
export class Numbers {
	#known = new Map<string, number>();
	of(name: string) {
		const n = this.#known.get(name) ?? this.#known.size + 1;
		this.#known.set(name, n);
		return n;
	}
}

/** One part as it stands, not turned. */
export const standing = (part: number, material: number, [x, y, z]: readonly number[]) => [
	...[part, material, x, y, z],
	...[0, 0, 0, 1],
	...[1, 0, 0]
];

/** Where everything is between two ticks of a program, `t` of the way from one to the next. What is
 * another part or material by then, or not there, stays as it was until it is. */
export function between(from: Float32Array, to: Float32Array, t: number): Float32Array {
	if (from.length !== to.length) return from;
	const all = from.slice();
	for (let i = 0; i < all.length; i += PLACE) {
		if (from[i] !== to[i] || from[i + 1] !== to[i + 1]) continue;
		let along = 0;
		for (let k = 5; k < 9; k++) along += from[i + k] * to[i + k];
		let long = 0;
		for (let k = 2; k < 10; k++) {
			const next = k >= 5 && k < 9 && along < 0 ? -to[i + k] : to[i + k];
			all[i + k] += (next - from[i + k]) * t;
			if (k >= 5 && k < 9) long += all[i + k] ** 2;
		}
		const whole = Math.sqrt(long) || 1;
		for (let k = 5; k < 9; k++) all[i + k] /= whole;
	}
	return all;
}

/** A step program's places, its own numbers for parts and materials changed to the kernel's. */
export function rebased(
	places: Float32Array,
	parts: (number | undefined)[],
	materials: (number | undefined)[],
	[x, y, z]: readonly number[]
): Float32Array {
	const all = places.slice();
	for (let i = 0; i < all.length; i += PLACE) {
		all[i] = parts[all[i]] ?? 0;
		all[i + 1] = materials[all[i + 1]] ?? 0;
		all[i + 2] += x;
		all[i + 3] += y;
		all[i + 4] += z;
	}
	return all;
}
