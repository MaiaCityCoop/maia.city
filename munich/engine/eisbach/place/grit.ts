// The close look of bark, concrete and earth, worked out once from noise that repeats: tone, the
// way each spot leans, and how deep it lies. Colour is the materials' business.
import {
	DataArrayTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { clamp, mix, smooth } from './dice';

export const GRIT = 512;
export const GRITS = ['bark', 'concrete', 'earth'] as const;
export const gritOf = (name: (typeof GRITS)[number]) => GRITS.indexOf(name);

/** A table of chance, 256 long, so that noise costs a look-up. */
const TABLE = Uint8Array.from({ length: 512 }, (_, i) => {
	const v = Math.sin((i % 256) * 91.7 + 3.1) * 43758.5453;
	return Math.floor((v - Math.floor(v)) * 256);
});
const roll = (x: number, y: number, seed: number) =>
	TABLE[(TABLE[(TABLE[x & 255]! + y) & 255]! + seed) & 255]! / 255;

/** Noise over 0..1 by 0..1 with a whole number of cells each way, so it repeats. */
function wave(u: number, v: number, nu: number, nv: number, seed: number): number {
	const [x, y] = [u * nu, v * nv];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	const [f, g] = [x - i, y - j];
	const [a, b] = [f * f * (3 - 2 * f), g * g * (3 - 2 * g)];
	const at = (di: number, dj: number) =>
		roll((((i + di) % nu) + nu) % nu, (((j + dj) % nv) + nv) % nv, seed);
	return mix(mix(at(0, 0), at(1, 0), a), mix(at(0, 1), at(1, 1), a), b);
}
const cloud = (u: number, v: number, nu: number, nv: number, seed: number, rounds: number) => {
	let [sum, all, weight] = [0, 0, 1];
	for (let k = 0; k < rounds; k++) {
		sum += weight * wave(u, v, nu << k, nv << k, seed + k * 13);
		all += weight;
		weight *= 0.55;
	}
	return sum / all;
};

type Relief = (u: number, v: number) => number;

/** How far a place lies from the border of its plate, over a grid that repeats.
 * A plate is what lies nearest to one of the points that chance has set, one to a cell. */
function plates(u: number, v: number, nu: number, nv: number, seed: number): number {
	const [x, y] = [u * nu, v * nv];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	let [one, two] = [9, 9];
	for (let a = i - 1; a <= i + 1; a++)
		for (let b = j - 1; b <= j + 1; b++) {
			const [p, q] = [((a % nu) + nu) % nu, ((b % nv) + nv) % nv];
			const [dx, dy] = [x - a - roll(p, q, seed), y - b - roll(p, q, seed + 1)];
			const far = Math.hypot(dx, dy);
			if (far < one) [one, two] = [far, one];
			else if (far < two) two = far;
		}
	return two - one;
}

/** Old bark: long plates with deep furrows between them, each broken into scales, and rough. */
const bark: Relief = (u, v) => {
	const [bend, fray] = [cloud(u, v, 6, 6, 7, 3) - 0.5, cloud(u, v, 24, 20, 43, 3) - 0.5];
	const [x, y] = [u + 0.07 * bend + 0.03 * fray, v + 0.05 * bend + 0.03 * fray];
	const long = smooth(0.02, 0.42, plates(x, y, 14, 4, 61));
	const scale = smooth(0, 0.3, plates(x + 0.01 * fray, y, 27, 17, 17));
	const sand = cloud(u, v, 60, 40, 88, 3) - 0.5;
	const worn = cloud(u, v, 11, 7, 5, 3);
	return clamp(long * (0.42 + 0.3 * worn + 0.28 * scale) + 0.8 * sand * (0.35 + 0.65 * long), 0, 1);
};

/** Round things strewn over a grid that repeats: how deep a place lies in the nearest one, 0 to 1.
 * Only a share of the cells holds one. */
function strewn(u: number, v: number, n: number, seed: number, share: number): number {
	const [x, y] = [u * n, v * n];
	const [i, j] = [Math.floor(x), Math.floor(y)];
	let deep = 0;
	for (let a = i - 1; a <= i + 1; a++)
		for (let b = j - 1; b <= j + 1; b++) {
			const [p, q] = [((a % n) + n) % n, ((b % n) + n) % n];
			if (roll(p, q, seed) > share) continue;
			const size = 0.12 + 0.5 * roll(p, q, seed + 1) ** 2;
			const [dx, dy] = [
				x - a - 0.2 - 0.6 * roll(p, q, seed + 2),
				y - b - 0.2 - 0.6 * roll(p, q, seed + 3)
			];
			const flat = 0.6 + 0.8 * roll(p, q, seed + 4);
			deep = Math.max(deep, 1 - Math.hypot(dx * flat, dy / flat) / size);
		}
	return deep;
}

/** Old concrete: nearly even, sandy, with pits where the air could not get out. */
const concrete: Relief = (u, v) => {
	const pits = smooth(0, 0.5, strewn(u, v, 34, 5, 0.3)) + smooth(0, 0.6, strewn(u, v, 80, 15, 0.2));
	const sand = cloud(u, v, 64, 64, 33, 3);
	return clamp(0.62 + 0.3 * (cloud(u, v, 5, 5, 71, 4) - 0.5) + 0.34 * (sand - 0.5) - 0.4 * pits);
};

/** Trodden earth: crumbs, small stones, shallow steps. */
const earth: Relief = (u, v) => {
	const crumbs = 0.5 * strewn(u, v, 58, 9, 0.7) ** 0.7 + 0.35 * strewn(u, v, 110, 29, 0.8) ** 0.7;
	const stones = 0.55 * strewn(u, v, 19, 49, 0.22) ** 0.5;
	const soft = 0.28 + 0.6 * (cloud(u, v, 6, 6, 3, 6) - 0.35);
	return clamp(soft + Math.max(crumbs * cloud(u, v, 9, 9, 77, 2) * 1.3, stones * 0.8));
};

const RELIEF: Record<(typeof GRITS)[number], { of: Relief; steep: number }> = {
	bark: { of: bark, steep: 3.4 },
	concrete: { of: concrete, steep: 2.4 },
	earth: { of: earth, steep: 4.5 }
};

/** Red is a tone of its own, green and blue lean right and up, alpha is the height. */
export function gritPicture(name: (typeof GRITS)[number]): Uint8Array {
	const { of, steep } = RELIEF[name];
	const high = new Float32Array(GRIT * GRIT);
	for (let y = 0, i = 0; y < GRIT; y++)
		for (let x = 0; x < GRIT; x++) high[i++] = of(x / GRIT, y / GRIT);
	const at = (x: number, y: number) => high[((y + GRIT) % GRIT) * GRIT + ((x + GRIT) % GRIT)]!;
	const out = new Uint8Array(GRIT * GRIT * 4);
	const lean = (v: number) => clamp(0.5 + v * steep * 0.5) * 255;
	for (let y = 0, o = 0; y < GRIT; y++)
		for (let x = 0; x < GRIT; x++, o += 4) {
			out[o] = clamp(0.25 + 0.5 * wave(x / GRIT, y / GRIT, 9, 9, 99) + 0.3 * at(x, y)) * 255;
			out[o + 1] = lean(at(x - 1, y) - at(x + 1, y));
			out[o + 2] = lean(at(x, y - 1) - at(x, y + 1));
			out[o + 3] = at(x, y) * 255;
		}
	return out;
}

/** All of them one after the other. */
export function* grits(): Generator<void, Uint8Array> {
	const all = new Uint8Array(GRIT * GRIT * 4 * GRITS.length);
	for (const [i, name] of GRITS.entries()) {
		all.set(gritPicture(name), i * GRIT * GRIT * 4);
		yield;
	}
	return all;
}

export function gritTexture(data: Uint8Array, anisotropy: number): DataArrayTexture {
	const texture = new DataArrayTexture(data as Uint8Array<ArrayBuffer>, GRIT, GRIT, GRITS.length);
	texture.format = RGBAFormat;
	texture.type = UnsignedByteType;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = anisotropy;
	texture.needsUpdate = true;
	return texture;
}

/** For every solid material of the place: a picture's lean laid on the surface's own normal. */
export const GRIT_GLSL = /* glsl */ `
uniform mediump sampler2DArray uGrit;
/** Sunlight that has been through the leaves: under a clear sky the shade is not black. */
uniform float uThrough;
vec3 gritLean = vec3(0.0);
/** Reads a picture and keeps its lean, strength k, along the two directions it lies in. */
vec4 grit(vec2 at, float layer, vec3 right, vec3 up, float k) {
	vec4 t = texture(uGrit, vec3(at, layer));
	gritLean += (right * (t.g - 0.5) + up * (t.b - 0.5)) * 2.0 * k;
	return t;
}
`;
export const GRIT_NORMAL = /* glsl */ `
	normal = normalize(normal + (viewMatrix * vec4(gritLean, 0.0)).xyz);
`;
