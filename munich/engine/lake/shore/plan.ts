// Reads the picture bake/lake/plan.ts draws: for any place at the lake the distance to the bank
// and to the nearest way's edge, the crowns above and what the way is made of. In a shader:
//
//   ${PLAN_GLSL}
//   vec4 here = lakePlan(at.xz);   // x metres from the bank (land +, water -), y metres from the
//                                  // edge of a way (- on it), z crowns 0..1, w tar 1, gravel 0
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, Vector4 } from 'three';
import { load } from '../../../city/pack';
import { BOX } from '../place';

/** One point a metre, in its middle. */
export const PLAN = { cols: BOX.maxX - BOX.minX, rows: BOX.maxZ - BOX.minZ } as const;
/** Steps of the picture's 256 a metre: from the bank, and from a way's edge. */
export const BANK = 10;
export const WAY = 25;
/** Metres one step of the baked heights is worth. */
export const STEP_UP = 0.004;
/** Metres after which a way's distance is only "far". */
export const HOLD = 127 / WAY;

export type Here = { bank: number; way: number; crowns: number; hard: number };
export type Plan = {
	texture: DataTexture;
	/** The uniforms PLAN_GLSL wants. */
	uniforms: { tLakePlan: { value: DataTexture }; uLakeBox: { value: Vector4 } };
	/** The same numbers without a shader; `out` is filled and given back. */
	at(x: number, z: number, out?: Here): Here;
	/** Metres over the calm water at whole metres of the box: groundAt() already worked out. */
	high: Float32Array;
};

export const PLAN_GLSL = /* glsl */ `
uniform sampler2D tLakePlan;
uniform vec4 uLakeBox;
vec4 lakePlan(vec2 at) {
	vec4 v = texture2D(tLakePlan, (at - uLakeBox.xy) * uLakeBox.zw);
	return vec4((v.xy * 255.0 - 128.0) / vec2(${BANK}.0, ${WAY}.0), v.zw);
}
`;

const answer: Here = { bank: 0, way: 0, crowns: 0, hard: 0 };

export function planOf(pixels: Uint8Array, high: Float32Array): Plan {
	const { cols, rows } = PLAN;
	const texture = new DataTexture(pixels, cols, rows, RGBAFormat);
	texture.minFilter = texture.magFilter = LinearFilter;
	texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
	texture.needsUpdate = true;
	const box = new Vector4(BOX.minX, BOX.minZ, 1 / cols, 1 / rows);
	return {
		texture,
		high,
		uniforms: { tLakePlan: { value: texture }, uLakeBox: { value: box } },
		at(x, z, out = answer) {
			const u = Math.min(Math.max(x - BOX.minX - 0.5, 0), cols - 1.001);
			const v = Math.min(Math.max(z - BOX.minZ - 0.5, 0), rows - 1.001);
			const [i, j] = [Math.floor(u), Math.floor(v)];
			const [f, g] = [u - i, v - j];
			const of = (k: number) => {
				const p = (a: number, b: number) => pixels[((j + b) * cols + i + a) * 4 + k]!;
				return (p(0, 0) * (1 - f) + p(1, 0) * f) * (1 - g) + (p(0, 1) * (1 - f) + p(1, 1) * f) * g;
			};
			out.bank = (of(0) - 128) / BANK;
			out.way = (of(1) - 128) / WAY;
			out.crowns = of(2) / 255;
			out.hard = of(3) / 255;
			return out;
		}
	};
}

/** The baked rows hold the change from point to point; this adds them up again. */
export function heightsOf(steps: Int16Array): Float32Array {
	const out = new Float32Array(steps.length);
	const wide = PLAN.cols + 1;
	for (let i = 0, h = 0; i < steps.length; i++) {
		h = i % wide ? h + steps[i]! : steps[i]!;
		out[i] = h * STEP_UP;
	}
	return out;
}

export async function loadPlan(url: string): Promise<Plan> {
	const { arrays } = await load(url);
	return planOf(arrays.plan as Uint8Array, heightsOf(arrays.high as Int16Array));
}
