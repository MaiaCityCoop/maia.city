// A manifest as the numbers a kernel takes: which materials there are, which parts, and where
// they stand. Plain functions, so a test can hold them without a GPU.
import { linkKey, type Link, type Loaded, type Manifest } from '../../../api/shared';
import { PLACE } from './program';

export type Dial = {
	label: string;
	min: number;
	max: number;
	step: number;
	value: number;
	light?: string;
};
export type ProgramData = {
	type: 'grow' | 'step' | 'shade' | 'gate' | 'look' | 'say' | 'cut' | 'draw' | 'face' | 'code';
	params: Record<string, Dial>;
	parts: string[];
	materials: string[];
	passes?: { file: string; size: number; level: number }[];
	apart?: string;
	/** A face's: what it is for, and data that fills it, as JSON. */
	face?: { for: string; example: string };
};
export type MaterialData = { shader: Link; params: Record<string, number> };
export type AssetData = {
	program: Link;
	seed: number;
	params: Record<string, number>;
	materials: Record<string, MaterialData>;
	/** Its parts belong together as they grew. */
	whole?: boolean;
	/** What it is shown in when it stands alone. */
	look?: MaterialData;
};
export type StepData = {
	id: string;
	program: Link;
	asset: string;
	place: [number, number, number];
	params: Record<string, number>;
	text: string;
};
/** Where somebody stands, and what they look at. */
export type View = {
	id: string;
	title: string;
	eye: readonly [number, number, number];
	look: readonly [number, number, number];
	fov: number;
};
/** How something stands in a world. */
export type Standing = {
	place: readonly number[];
	/** Degrees round its own middle, against the clock as seen from above. */
	turn?: number;
	/** How many times as large as it grew. */
	size?: number;
	/** It stands round everything and throws no shadow, as a hall does. */
	around?: boolean;
};
/** A world's light by the hour: what is set of the sun, the sky and its look. */
export type Day = {
	starts: number;
	/** The face that moves the hour. */
	slider?: Link;
	keys: {
		id: string;
		at: number;
		light: {
			sun?: Partial<WorldData['sun']>;
			sky?: { strength: number };
			look?: Record<string, number>;
		};
	}[];
};
export type WorldData = {
	seconds: number;
	/** The hash of its picture in the Playground. */
	thumbnail?: string;
	/** No more lines than this in full screen. */
	lines?: number;
	sun: { height: number; turn: number; strength: number; warmth: number };
	sky: { strength: number };
	day?: Day;
	look?: MaterialData;
	floor: MaterialData;
	assets: Record<string, Link>;
	nodes: (Standing & { id: string; asset: string; parts: string[]; ground?: string[] })[];
	steps: StepData[];
	views?: View[];
};

export const dataOf = <T>(doc: Loaded) => doc.data as T;
export function linked(m: Manifest, link: Link): Loaded {
	const doc = m.docs[linkKey(link)];
	if (!doc) throw new Error(`${link.doc} at ${link.at} is not in this version`);
	return doc;
}

/** How a manifest names one of its documents. */
export function linkOf(m: Manifest, doc: Loaded): Link {
	const key = Object.entries(m.docs).find(([, d]) => d === doc)?.[0];
	if (!key) throw new Error(`${doc.title} is not in this version`);
	return { doc: doc.id, at: key.slice(linkKey({ doc: doc.id, at: '' }).length) };
}

/** Every setting a program names, with the asset's own where it has one. */
export const settings = (program: Loaded, own: Record<string, number>) =>
	Object.fromEntries(
		Object.entries(dataOf<ProgramData>(program).params ?? {})
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([name, dial]) => [name, own[name] ?? dial.value])
	);

/** The parts that carry somebody who walks, each by its asset and its name, and how it stands. */
export const carrying = ({ nodes, assets }: WorldData) =>
	nodes.flatMap((how) =>
		(how.ground ?? []).map((part) => ({ key: `${linkKey(assets[how.asset])} ${part}`, how }))
	);

/** What a world's look says of each of its settings. */
export function dialsOf(m: Manifest, world: Link): Record<string, Dial> {
	const { look } = dataOf<WorldData>(linked(m, world));
	return look ? (dataOf<ProgramData>(linked(m, look.shader)).params ?? {}) : {};
}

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

const most = (all: readonly number[]) => Math.max(...all);
/** Wider than this to each side, a part is no piece to put on a table. */
const LARGE = 4;
/** Parts beside each other on the floor, each as wide as it is; answers where, and how wide the
 * row is and how high. What is large (a hall, a meadow) stands as it grew, all round one middle;
 * so does what is one thing (`whole`), which is looked at from outside, its lowest on the floor. */
export function row(boxes: readonly Box[], whole = false) {
	const GAP = 0.12;
	if (whole) {
		const [wide, top] = [boxes.map((b) => b.wide), boxes.map((b) => b.top)].map(most);
		const low = -most(boxes.map((b) => -b.low));
		const places = boxes.map(() => [0, -low, 0]);
		return { places, large: false, width: wide * 2, height: top - low };
	}
	const width = boxes.reduce((n, b) => n + b.wide * 2 + GAP, -GAP);
	let x = -width / 2;
	const large = boxes.some((b) => b.wide > LARGE);
	const places = boxes.map((b) => {
		if (large) return [0, 0, 0];
		const at = [x + b.wide, -b.low, 0];
		x += b.wide * 2 + GAP;
		return at;
	});
	const deep = Math.max(...boxes.map((b) => b.wide * 2));
	return {
		places,
		large,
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

/** One part as it stands: its place, its turn as a quaternion, its size, no seed, and how. */
export function standing(part: number, material: number, how: Standing): number[] {
	const { place, turn = 0, size = 1, around = false } = how;
	const half = (turn * Math.PI) / 360;
	return [
		...[part, material, ...place],
		...[0, Math.sin(half), 0, Math.cos(half)],
		...[size, 0, around ? 1 : 0]
	];
}

type Some = readonly (number | undefined)[];
/** Every part and every material that programs may place, each at least once, in the middle. A GPU
 * takes its time over what it draws for the first time: it is to do so before the film begins. */
export function eachOnce(all: readonly { parts: Some; materials: Some }[]): number[] {
	const there = (some: Some) => some.filter((n) => n !== undefined);
	return all.flatMap((one) => {
		const [parts, materials] = [there(one.parts), there(one.materials)];
		if (!parts.length || !materials.length) return [];
		return Array.from({ length: Math.max(parts.length, materials.length) }, (_, i) =>
			standing(parts[i % parts.length], materials[i % materials.length], { place: [0, 0, 0] })
		).flat();
	});
}

type Places = Float32Array;
/** Where in a place its size stands, and its seed. */
const [SIZE, SEED] = [9, 10];
/** How fast something goes at a tick, from what it does before and after: still where it turns
 * around, so that it never swings past what the program said. */
const pace = (before: number, after: number) =>
	before * after > 0 ? (2 * before * after) / (before + after) : 0;

/** Where everything is between two ticks of a program, `t` of the way from one to the next, on a
 * curve through the ticks around them: on straight lines it would change its speed at every tick,
 * which slow motion shows. What only changes its shape (the same material and seed, another part)
 * goes on too, in its old shape and size until the tick; what is another thing by then waits. */
export function between(ticks: readonly [Places, Places, Places, Places], t: number): Places {
	const [, from, to] = ticks;
	if (from.length !== to.length) return from;
	const all = from.slice();
	const same = (other: Places, i: number) =>
		other.length === from.length &&
		other[i + 1] === from[i + 1] &&
		(other[i] === from[i] || other[i + SEED] === from[i + SEED]);
	for (let i = 0; i < all.length; i += PLACE) {
		if (!same(to, i)) continue;
		// Before the first and after the last tick it knows, it goes on as it goes in between.
		const [before, after] = [ticks[0], ticks[3]].map((p) => (same(p, i) ? p : null));
		const sign = (p: Places) => {
			let along = 0;
			for (let k = 5; k < 9; k++) along += from[i + k] * p[i + k];
			return along < 0 ? -1 : 1;
		};
		const [s0, s2, s3] = [before ? sign(before) : 1, sign(to), after ? sign(after) : 1];
		let long = 0;
		for (let k = 2; k < (to[i] === from[i] ? SEED : SIZE); k++) {
			const turns = k >= 5 && k < 9;
			const [a, b] = [from[i + k], to[i + k] * (turns ? s2 : 1)];
			const rise = b - a;
			const came = before ? a - before[i + k] * (turns ? s0 : 1) : rise;
			const goes = after ? after[i + k] * (turns ? s3 : 1) - b : rise;
			const [p, q] = [pace(came, rise), pace(rise, goes)];
			const u = 1 - t;
			all[i + k] = a + rise * t * t * (3 - 2 * t) + p * t * u * u - q * t * t * u;
			if (turns) long += all[i + k] ** 2;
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
