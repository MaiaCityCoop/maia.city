// The ground on both banks: trodden earth on the ledge, a slope of leaf mould and roots, asphalt
// paths, and behind the deck the shallow brown water over concrete. Its points are in earth.ts.
import { DoubleSide, MeshStandardMaterial, type DataArrayTexture } from 'three';
import { weathered } from '../../surface';
import { WAVE_SEAM_GLSL, waveSeam } from '../seam';
import { ZERO } from '../plan';
import { SKIRT } from './earth';
import { GRIT_GLSL, GRIT_NORMAL, gritOf } from './grit';
import { layerOf } from './layers';
import { SHADE_GLSL, stone } from './stone';

export const ground = {
	uSheet: { value: null as DataArrayTexture | null },
	/** Share of the ground's leaves that lie there now, and how brown or bright they are. */
	uLitter: { value: 0.5 },
	uBright: { value: 0 }
};

const HEAD = /* glsl */ `
#define SKIRT ${SKIRT.toFixed(1)}
varying vec4 vLookG;
uniform mediump sampler2DArray uSheet;
uniform float uLeafy, uLitter, uBright;
${WAVE_SEAM_GLSL}
${GRIT_GLSL}
float solidLight = 1.0;
float solidRough = 0.95;
/** Dead leaves: which one lies on top here, and its colour between fresh fallen and rotten. */
vec4 fallen(vec2 at, float share, out vec3 tone) {
	vec4 t = texture(uSheet, vec3(at, ${layerOf('litter')}.0));
	float shown = 1.0 - smoothstep(share - 0.02, share + 0.02, t.b);
	vec3 rot = mix(vec3(0.09, 0.057, 0.037), vec3(0.26, 0.155, 0.09), t.g);
	vec3 bright = mix(vec3(0.24, 0.1, 0.05), vec3(0.8, 0.48, 0.22), t.g * t.g * t.g);
	tone = mix(rot, bright, uBright * (0.45 + 0.55 * fract(t.g * 5.0))) * (0.12 + 1.35 * t.r * t.r)
		* (1.0 + 1.6 * uBright * step(0.74, fract(t.g * 11.0)));
	float turn = t.g * 40.0;
	gritLean = mix(gritLean, vec3(cos(turn), 0.0, sin(turn)) * 0.45, shown);
	return vec4(t.rgb, shown);
}
`;

const COLOUR = /* glsl */ `
	// In the city the rest of it is the city's.
	if (uWaveThere > 0.5 && !atWave(vCity.xz, -SKIRT)) discard;
	vec2 at = vCity.xz;
	// A steep bank is looked at from the side, or its leaves would be drawn out to streaks.
	vec3 faces = normalize(cross(dFdx(vCity), dFdy(vCity)));
	float bank = step(abs(faces.y), 0.66);
	if (bank > 0.5) at = vec2(dot(at, normalize(vec2(-faces.z, faces.x))), 1.2 * vCity.y);
	float feet = vLookG.y, paved = vLookG.z;
	vec3 X = vec3(1.0, 0.0, 0.0), Z = vec3(0.0, 0.0, -1.0);
	float wide = cityNoise(at * 0.33), middle = cityNoise(at * 1.3 + 5.0);
	vec4 t = grit(vec2(at.x, -at.y) / 1.9, ${gritOf('earth')}.0, X, Z, 1.0);
	vec4 fine = grit(vec2(at.y, at.x) * 1.4, ${gritOf('earth')}.0, X, Z, 0.45);
	vec3 made = mix(vec3(0.04, 0.0245, 0.0145), vec3(0.2, 0.128, 0.078), t.a * 0.7 + fine.a * 0.4)
		* (0.7 + 0.6 * wide);
	// Where feet have been the earth is bare, pale when dry and polished when wet.
	made *= mix(1.0, 1.12, feet);
	vec3 leaf_;
	float share = uLitter * mix(1.15, 0.5, smoothstep(0.1, 0.8, feet + 0.4 * (middle - 0.5)))
		* mix(0.75, 1.15, wide) * (1.0 - 0.75 * paved) * (1.0 - 0.6 * bank);
	vec4 top = fallen(at / 1.35 + 0.02 * vec2(middle, wide), share, leaf_);
	made = mix(made, leaf_, top.a);
	// Moss and seedlings in the quiet corners.
	float moss = smoothstep(0.62, 0.85, cityNoise(at * 0.8 + 40.0) * 0.7 + 0.35 * fine.a) * (1.0 - feet) * (1.0 - top.a);
	made = mix(made, vec3(0.08, 0.11, 0.025) * (0.5 + fine.r), moss * 0.7);
	vec3 road = vec3(0.2, 0.185, 0.165) * (0.6 + 0.5 * t.r + 0.35 * (fine.a - 0.5));
	made = mix(made, mix(road, leaf_, top.a * 0.9), smoothstep(0.35, 0.65, paved + 0.15 * (middle - 0.5)));
	// The kerb is splashed all day: dark, and a film of water in every hollow.
	float splash = smoothstep(0.62, 0.18, vCity.y - (${ZERO.toFixed(3)}) - 0.3 + 0.3 * (middle - 0.5) - 0.35 * feet);
	made *= mix(1.0, 0.45, splash);
	solidRough = mix(0.96, 0.16 + 0.5 * t.a, splash * (0.4 + 0.6 * feet));
	// Far off its lumps are finer than a pixel and would only stripe.
	gritLean *= smoothstep(45.0, 9.0, length(vViewPosition));
	if (vLookG.w > 0.5) {
		// Ankle-deep and brown, over concrete with leaves on it; small rings run over it.
		float wave = sin(dot(at, vec2(7.0, 3.0)) + uTime * 1.9 + 3.0 * cityNoise(at * 2.0))
			+ sin(dot(at, vec2(-4.0, 9.0)) - uTime * 2.4 + 4.0 * cityNoise(at * 1.4 + 3.0));
		gritLean = vec3(0.022 * wave, 0.0, 0.03 * (cityNoise(at * 3.0 + uTime * 0.4) - 0.5));
		made = mix(vec3(0.05, 0.029, 0.009), vec3(0.14, 0.085, 0.03), cityNoise(at * 0.9) * 0.7 + 0.3 * middle);
		made = mix(made, leaf_ * 0.5, top.a * 0.6 * smoothstep(0.45, 0.8, middle));
		solidRough = 0.12;
	}
	diffuseColor.rgb = made;
	solidLight = mix(1.0 - (1.0 - vLookG.x) * 0.4, vLookG.x, uLeafy) * (vLookG.w > 0.5 ? 0.75 : 1.0);
`;

export function groundMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.95, side: DoubleSide });
	weathered(material, {
		...{ soak: 0.42, film: 0.2, head: HEAD, colour: COLOUR },
		rough: 'roughnessFactor = solidRough;'
	});
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, stone, ground, waveSeam);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec4 look;\nvarying vec4 vLookG;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLookG = look;');
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${GRIT_NORMAL}`)
			.replace('#include <aomap_fragment>', SHADE_GLSL);
	};
	material.customProgramCacheKey = () => 'eisbach-ground';
	return material;
}
