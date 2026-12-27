// The light of ten thousand bulbs without a single lamp: a small picture of the field from above
// says how bright and how warm it is at every spot after dark. Ground, walls and people read it.
import {
	DataTexture,
	LinearFilter,
	type MeshStandardMaterial,
	RGBAFormat,
	UnsignedByteType
} from 'three';
import { also } from '../../lake/seehaus/skins';
import { CROSSING, TURN } from '../site';

/** The piece of the field the pictures cover, in its own metres. */
export const SHEET = { a: -245, b: -580, wide: 560, long: 960 } as const;
const [W, H] = [140, 240];

export type Glow = {
	a: number;
	b: number;
	/** Metres to where it has faded, and its colour times its strength. */
	reach: number;
	hue: readonly [number, number, number];
};

/** Strongest light that can be told, in the renderer's units. */
const MOST = 11;

export function glowMap(glows: readonly Glow[]): DataTexture {
	const sum = new Float32Array(W * H * 3);
	const [sa, sb] = [SHEET.wide / W, SHEET.long / H];
	for (const { a, b, reach, hue } of glows) {
		const [i, j] = [(a - SHEET.a) / sa - 0.5, (b - SHEET.b) / sb - 0.5];
		const [ri, rj] = [reach / sa, reach / sb];
		for (let y = Math.max(Math.ceil(j - rj), 0); y <= Math.min(Math.floor(j + rj), H - 1); y++)
			for (let x = Math.max(Math.ceil(i - ri), 0); x <= Math.min(Math.floor(i + ri), W - 1); x++) {
				const far = Math.hypot((x - i) * sa, (y - j) * sb) / reach;
				if (far >= 1) continue;
				const share = (1 - far * far) ** 2;
				for (let k = 0; k < 3; k++) sum[(y * W + x) * 3 + k]! += hue[k]! * share;
			}
	}
	const out = new Uint8Array(W * H * 4);
	for (let i = 0; i < W * H; i++)
		for (let k = 0; k < 3; k++) {
			// Many lamps together never get brighter than an eye would let them.
			const v = MOST * (1 - Math.exp(-sum[i * 3 + k]! / MOST));
			out[i * 4 + k] = Math.round(Math.sqrt(v / MOST) * 255);
		}
	const map = new DataTexture(out, W, H, RGBAFormat, UnsignedByteType);
	map.minFilter = map.magFilter = LinearFilter;
	map.needsUpdate = true;
	return map;
}

export const fairLight = {
	uFair: { value: null as DataTexture | null },
	/** 0 by day or while the field is empty, 1 on a night of the fair. */
	uFairOn: { value: 0 },
	/** How many times the sky's light arrives in the shade, see `skyFill`. */
	uFairFill: { value: 1 }
};
/**
 * On a wide open field pale ground and canvas throw the sun into every shade: a camera sees sunlit
 * asphalt five times as bright as shaded, not ten times as a sky alone would leave it. The empty
 * field has no canvas, and under a high sun its bare asphalt would only turn pale.
 */
export function skyFill(air: { night: number; cover: number; fog: number }, open: boolean): number {
	const sunny = Math.min(Math.max((0.85 - air.cover) / 0.3, 0), 1) * (1 - air.fog);
	return 1 + (open ? 1.45 : 0.25) * (1 - air.night) * sunny;
}

const f = (v: number) => v.toFixed(5);
export const FAIR_GLSL = /* glsl */ `
uniform sampler2D uFair;
uniform float uFairOn;
uniform float uFairFill;
/** The fair's light at a point of the city on something that looks along n. */
vec3 fairLight(vec3 city, vec3 n) {
	if (uFairOn < 0.004) return vec3(0.0);
	vec2 d = city.xz - vec2(${f(CROSSING[0])}, ${f(CROSSING[1])});
	mat2 turn = mat2(${f(Math.cos(TURN))}, ${f(-Math.sin(TURN))}, ${f(Math.sin(TURN))}, ${f(Math.cos(TURN))});
	// A wall is lit from before it, not from where it stands.
	vec2 at = turn * (d + n.xz * 3.5);
	vec2 uv = (at - vec2(${f(SHEET.a)}, ${f(SHEET.b)})) / vec2(${f(SHEET.wide)}, ${f(SHEET.long)});
	if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
	vec3 root = texture2D(uFair, uv).rgb;
	float high = city.y + 7.0;
	float fade = exp(-max(high - 3.5, 0.0) / 11.0);
	return root * root * ${f(MOST)} * uFairOn * fade * (0.72 + 0.28 * abs(n.y));
}
`;

/** Lets a weathered material of somebody else stand in the fair's light: people, above all. */
export function inFairLight(m: MeshStandardMaterial): MeshStandardMaterial {
	return also(m, 'fair light', (shader) => {
		Object.assign(shader.uniforms, fairLight);
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${FAIR_GLSL}\nvoid main() {`)
			.replace(
				'#include <lights_fragment_end>',
				`#include <lights_fragment_end>
				reflectedLight.indirectDiffuse *= uFairFill;
				reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * PI
					* fairLight(vCity, inverseTransformDirection(normal, viewMatrix));`
			);
	});
}
