// How a breeze roughens the lake: one picture of slopes, sixty waves of many lengths and ways that
// fit its edges, read several times at different sizes. Beside the slope stands its square, so the
// smaller copies for the distance know how rough the water is that they no longer show: far water
// blurs what it mirrors instead of turning flat (after Olano and Baker's LEAN mapping).
import {
	DataTexture,
	DataUtils,
	HalfFloatType,
	LinearFilter,
	LinearMipmapLinearFilter,
	RepeatWrapping,
	RGBAFormat
} from 'three';

const SIDE = 256;
const hash = (n: number) => {
	const v = Math.sin(n * 91.7 + 13.3) * 43758.5453;
	return v - Math.floor(v);
};

/** Slopes to x and z of waves that repeat after one picture; their mean square is 1 in sum. */
export function slopes(side = SIDE): Float32Array {
	const out = new Float32Array(side * side * 2);
	const across = new Float64Array(side * 2);
	for (let n = 0; n < 64; n++) {
		// Whole waves per picture, long ones and short ones alike often on each scale.
		const length = 3 * 2 ** (hash(n) * 3.7);
		// Most waves run with the wind (along x), some across, few against it.
		const turn = (hash(n + 71) - 0.5) * 2;
		const way = Math.sign(turn) * Math.abs(turn) ** 1.35 * 1.75;
		const [kx, kz] = [Math.round(length * Math.cos(way)), Math.round(length * Math.sin(way))];
		if (!kx && !kz) continue;
		const phase = hash(n + 137) * Math.PI * 2;
		const k = Math.hypot(kx, kz);
		const steep = k ** -0.12 * (0.6 + 0.8 * hash(n + 211));
		// The cosine of a sum, from two short tables: a million cosines take a quarter of a second.
		for (let i = 0; i < side; i++) {
			const a = ((kx * i) / side) * Math.PI * 2 + phase;
			across[i * 2] = steep * Math.cos(a);
			across[i * 2 + 1] = steep * Math.sin(a);
		}
		for (let j = 0; j < side; j++) {
			const b = ((kz * j) / side) * Math.PI * 2;
			const [c, d] = [Math.cos(b), Math.sin(b)];
			for (let i = 0, o = j * side * 2; i < side; i++, o += 2) {
				const s = across[i * 2]! * c - across[i * 2 + 1]! * d;
				out[o]! += (s * kx) / k;
				out[o + 1]! += (s * kz) / k;
			}
		}
	}
	const even = Math.sqrt((side * side) / out.reduce((sum, v) => sum + v * v, 0));
	return out.map((v) => v * even);
}

/** Slope x, slope z and the mean of their squares; every level is the mean of four points. */
export function slopeLevels(side = SIDE): Float32Array[] {
	const flat = slopes(side);
	let now = new Float32Array(side * side * 4);
	for (let i = 0; i < side * side; i++) {
		const [x, z] = [flat[i * 2]!, flat[i * 2 + 1]!];
		now.set([x, z, x * x + z * z, 1], i * 4);
	}
	const levels = [now];
	for (let s = side / 2; s >= 1; s /= 2) {
		const next = new Float32Array(s * s * 4);
		for (let j = 0; j < s; j++)
			for (let i = 0; i < s; i++)
				for (let c = 0; c < 4; c++) {
					const at = (j * s * 4 + i * 2) * 4 + c;
					const below = at + s * 8;
					next[(j * s + i) * 4 + c] = (now[at]! + now[at + 4]! + now[below]! + now[below + 4]!) / 4;
				}
		levels.push(next);
		now = next;
	}
	return levels;
}

let kept: DataTexture | undefined;

/** One picture for the water and for the light it throws on its bed; it stays for the next lake. */
export function slopeTexture(): DataTexture {
	kept ??= drawn();
	return kept;
}

function drawn(): DataTexture {
	const levels = slopeLevels().map((level, i) => ({
		data: Uint16Array.from(level, DataUtils.toHalfFloat),
		width: SIDE >> i,
		height: SIDE >> i
	}));
	const texture = new DataTexture(levels[0]!.data, SIDE, SIDE, RGBAFormat, HalfFloatType);
	texture.mipmaps = levels;
	texture.generateMipmaps = false;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.magFilter = LinearFilter;
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.anisotropy = 4;
	texture.needsUpdate = true;
	return texture;
}
