// Reads assets/people.bin: means, modes and nets of the measured body, and gives back the skin of
// one person at one grade. bake/people/index.ts writes it.
import { type Arrays, unpack } from '../../../city/pack';
import {
	BODY_MODES,
	type Eyes,
	type Field,
	FIELDS,
	type Form,
	type Grade,
	type Hull,
	KINDS,
	type Kind,
	type Shares,
	type Skin,
	type SkinName,
	type Yoke
} from './contract';

type HullName = 'trunk' | 'arm' | 'leg';
type HullMeta = { from: number; to: number; rows: number; round: number };
export type Meta = {
	/** Fingerprint of what it was made from. */
	source: string;
	/** Steps of a metre. */
	unit: number;
	/** The right eye of every kind: its middle and its radius. */
	eyes: Record<Kind, [number, number, number, number]>;
	skins: Record<
		SkinName,
		{ points: Record<Grade, number>; modes: readonly string[]; reach: readonly number[] }
	>;
	hulls: Record<HullName, HullMeta>;
	/** The sheet over the shoulders: points across and deep, where it begins, metres a step. */
	yoke: { wide: number; deep: number; front: number; step: number; low: number };
	/** Maps of folds one after the other: points across and up, metres a byte of 127 stands for. */
	folds: { wide: number; tall: number; deep: number };
};
export type PeopleFile = { meta: Meta; arrays: Arrays };

export const read = (bytes: ArrayBuffer): PeopleFile => unpack<Meta>(bytes);

/** Points of a skin's stored half as one person has them, the finest net of it. */
function shaped(file: PeopleFile, name: SkinName, kind: Kind, shares: Shares): Float32Array {
	const { unit, skins } = file.meta;
	const { points, modes, reach } = skins[name];
	const n = points.closest;
	const kinds = file.arrays[`${name}-kinds`] as Int16Array;
	const ways = file.arrays[`${name}-modes`] as Uint8Array;
	const g = KINDS.indexOf(kind);
	const out = new Float32Array(n * 3);
	for (let c = 0; c < 3; c++)
		for (let i = 0; i < n; i++)
			out[i * 3 + c] = (kinds[c * n + i]! + (g ? kinds[(g * 3 + c) * n + i]! : 0)) / unit;
	for (const [m, mode] of modes.entries()) {
		const much = shares[mode as keyof Shares] ?? 0;
		if (!much) continue;
		const step = (much * reach[m]!) / 127;
		for (let c = 0; c < 3; c++)
			for (let i = 0; i < n; i++) out[i * 3 + c]! += (ways[(m * 3 + c) * n + i]! - 128) * step;
	}
	return out;
}

/** The way out at every point of a net; both halves of a head meet without a crease. */
function normalsOf(p: Float32Array, triangles: Uint16Array | Uint32Array): Float32Array {
	const n = new Float32Array(p.length);
	for (let t = 0; t < triangles.length; t += 3) {
		const [a, b, c] = [triangles[t]! * 3, triangles[t + 1]! * 3, triangles[t + 2]! * 3];
		const [ex, ey, ez] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
		const [fx, fy, fz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
		const [x, y, z] = [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx];
		for (const i of [a, b, c]) {
			n[i]! += x;
			n[i + 1]! += y;
			n[i + 2]! += z;
		}
	}
	return n;
}

type Half = { points: Float32Array; out: Float32Array };
const halves = new WeakMap<PeopleFile, Map<string, Half>>();
/** Points and ways out of the finest net. Hair, lids, beard and every grade ask for the same head. */
function halfOf(file: PeopleFile, name: SkinName, kind: Kind, shares: Shares): Half {
	const known = halves.get(file) ?? new Map<string, Half>();
	halves.set(file, known);
	const key = `${name} ${kind} ${JSON.stringify(shares)}`;
	let half = known.get(key);
	if (!half) {
		const points = shaped(file, name, kind, shares);
		half = { points, out: normalsOf(points, file.arrays[`${name}-closest`] as Uint16Array) };
		known.set(key, half);
	}
	return half;
}

/** One piece of skin of one person. A head comes whole, a limb as the right one. */
export function skinOf(
	file: PeopleFile,
	name: SkinName,
	kind: Kind,
	shares: Shares,
	grade: Grade
): Skin {
	const { points: counts } = file.meta.skins[name];
	const [all, n] = [counts.closest, counts[grade]];
	// Light falls on every grade as on the finest: its normals are taken from there.
	const { points: half, out } = halfOf(file, name, kind, shares);
	const net = file.arrays[`${name}-${grade}`] as Uint16Array;
	const known = file.arrays[`${name}-fields`] as Uint8Array;
	const holds = file.arrays[`${name}-holds`] as Uint8Array;
	const whole = name === 'head';
	const size = whole ? n * 2 : n;
	const kinds = file.arrays[`${name}-kinds`] as Int16Array;
	const isMiddle = (i: number) => whole && kinds[i] === 0;
	const skin: Skin = {
		points: new Float32Array(size * 3),
		normals: new Float32Array(size * 3),
		triangles: new Uint32Array(net.length * (whole ? 2 : 1)),
		holds: new Float32Array(size * 3),
		fields: Object.fromEntries(FIELDS.map((f) => [f, new Float32Array(size)])) as Record<
			Field,
			Float32Array
		>
	};
	const put = (to: Float32Array, i: number, x: number, y: number, z: number) => {
		to[i * 3] = x;
		to[i * 3 + 1] = y;
		to[i * 3 + 2] = z;
	};
	for (let i = 0; i < size; i++) {
		const own = i % n;
		const side = i < n ? 1 : -1;
		const middle = isMiddle(own);
		const [x, y, z] = [out[own * 3]!, out[own * 3 + 1]!, out[own * 3 + 2]!];
		const long = Math.hypot(middle ? 0 : x, y, z) || 1;
		const at = own * 3;
		put(skin.points, i, middle ? 0 : side * half[at]!, half[at + 1]!, half[at + 2]!);
		put(skin.normals, i, middle ? 0 : (side * x) / long, y / long, z / long);
		put(skin.holds, i, holds[at]!, holds[at + 1]!, holds[at + 2]! / 255);
	}
	for (const [f, field] of FIELDS.entries()) {
		const to = skin.fields[field];
		for (let i = 0; i < size; i++) to[i] = known[f * all + (i % n)]! / 255;
	}
	skin.triangles.set(net);
	if (whole)
		for (let t = 0; t < net.length; t += 3)
			skin.triangles.set([net[t]! + n, net[t + 2]! + n, net[t + 1]! + n], net.length + t);
	return skin;
}

export function eyesOf(file: PeopleFile, kind: Kind): Eyes {
	const [x, y, z, r] = file.meta.eyes[kind];
	return { at: [x, y, z], r };
}

/** The lines the hulls go round; of limbs the right ones. */
export const AXIS: Record<HullName, Hull['axis']> = {
	trunk: () => [0, 0.008],
	// The middle of a hanging arm, as models/arms.ts has it.
	arm: (y) => [
		y > 1.15 ? 0.183 + (1.43 - y) * 0.028 : 0.191 + (1.15 - y) * 0.012,
		0.013 - 0.05 * Math.max(1.12 - y, 0)
	],
	leg: () => [0.09, 0.004]
};

function hullOf(file: PeopleFile, name: HullName, kind: Kind, shares: Shares): Hull {
	const { from, to, rows, round } = file.meta.hulls[name];
	const size = rows * round;
	const own = file.arrays[`hull-${name}`]!.subarray(KINDS.indexOf(kind) * size) as Uint16Array;
	const ways = file.arrays[`hull-${name}-modes`] as Int16Array;
	const table = Float32Array.from({ length: size }, (_, k) =>
		BODY_MODES.reduce((sum, mode, m) => sum + (shares[mode] ?? 0) * ways[m * size + k]!, own[k]!)
	);
	return {
		...{ from, to, axis: AXIS[name] },
		reach(angle, y) {
			const r = Math.min(Math.max(((y - from) / (to - from)) * (rows - 1), 0), rows - 1.001);
			const a = ((((angle / (Math.PI * 2)) % 1) + 1) % 1) * round;
			const [r0, a0] = [Math.floor(r), Math.floor(a)];
			const at = (dr: number, da: number) => table[(r0 + dr) * round + ((a0 + da) % round)]!;
			const row = (dr: number) => at(dr, 0) + (at(dr, 1) - at(dr, 0)) * (a - a0);
			return (row(0) + (row(1) - row(0)) * (r - r0)) / 1e4;
		}
	};
}

/** Heights of the shoulders' sheet, the same on both sides. */
export function yokeOf(file: PeopleFile, kind: Kind): Yoke {
	const { wide, deep, front, step } = file.meta.yoke;
	const size = wide * deep;
	const own = file.arrays.yokes!.subarray(KINDS.indexOf(kind) * size) as Uint16Array;
	return (x, z) => {
		const u = Math.min(Math.abs(x) / step, wide - 1.001);
		const v = Math.min(Math.max((z - front) / step, 0), deep - 1.001);
		const [i, k] = [Math.floor(u), Math.floor(v)];
		const row = (d: number) => {
			const o = (k + d) * wide + i;
			return own[o]! + (own[o + 1]! - own[o]!) * (u - i);
		};
		return (row(0) + (row(1) - row(0)) * (v - k)) / 1e4;
	};
}

/** The hull of the trunk, of the right arm and of the right leg. */
export const formOf = (file: PeopleFile, kind: Kind, shares: Shares): Form => ({
	trunk: hullOf(file, 'trunk', kind, shares),
	arm: hullOf(file, 'arm', kind, shares),
	leg: hullOf(file, 'leg', kind, shares)
});

/** Metres the folds of a map stand out: its number, turns around from the front, share of the way up. */
export function foldsIn(file: PeopleFile): (map: number, across: number, up: number) => number {
	const { wide, tall, deep } = file.meta.folds;
	const all = file.arrays.folds as Uint8Array;
	const weights = (t: number) => [
		(1 - t) ** 3 / 6,
		(3 * t ** 3 - 6 * t * t + 4) / 6,
		(-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
		t ** 3 / 6
	];
	return (map, across, up) => {
		const [u, v] = [(across - Math.floor(across)) * wide, up * tall - 0.5];
		const [i, r] = [Math.floor(u), Math.floor(v)];
		const [a, b] = [weights(u - i), weights(v - r)];
		let sum = 0;
		for (let d = 0; d < 4; d++) {
			const row = (map * tall + Math.min(Math.max(r + d - 1, 0), tall - 1)) * wide;
			for (let c = 0; c < 4; c++)
				sum += b[d]! * a[c]! * (all[row + ((i + c - 1 + wide) % wide)]! - 128);
		}
		return (sum * deep) / 127;
	};
}
