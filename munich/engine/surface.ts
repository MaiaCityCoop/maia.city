// One set of uniforms for the whole city, and the one way a material takes part in the weather.
// weathered() darkens and polishes what is wet, whitens what faces up in snow, and lets the clouds
// throw their shadow on everything alike.
import { Vector2, Vector3, type MeshStandardMaterial, type Texture } from 'three';
import type { Frame } from './part';
import { snowGlsl } from './snow';

export const shared = {
	uTime: { value: 0 },
	uWet: { value: 0 },
	uSnow: { value: 0 },
	uNight: { value: 0 },
	uWind: { value: new Vector2() },
	uSun: { value: new Vector3(0, 1, 0) },
	uClouds: { value: null as Texture | null },
	/** Metres the cloud shadow map spans, and its offset in metres (it drifts with the wind). */
	uCloudSpan: { value: 6000 },
	uCloudAt: { value: new Vector2() },
	uCloudDark: { value: 0 }
};

export function share(frame: Frame): void {
	shared.uTime.value = frame.time;
	shared.uWet.value = frame.air.wet;
	shared.uSnow.value = frame.air.snow;
	shared.uNight.value = frame.air.night;
	shared.uWind.value.set(...frame.air.windTo).multiplyScalar(frame.air.wind);
	shared.uSun.value.set(...frame.sun.dir);
}

/** The brightest a surface gets: many times a white wall in the sun. */
const GLINT = '90.0';

const DECLARE = /* glsl */ `
varying vec3 vCity;
varying vec3 vUpward;
uniform float uTime, uWet, uSnow, uNight, uCloudSpan, uCloudDark;
uniform vec2 uWind, uCloudAt;
uniform vec3 uSun;
uniform sampler2D uClouds;
float cityHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cityNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(cityHash(i), cityHash(i + vec2(1, 0)), f.x),
		mix(cityHash(i + vec2(0, 1)), cityHash(i + vec2(1, 1)), f.x), f.y);
}
/** 1 in the sun, less under a cloud, at a point of the city. */
float cloudLight(vec3 at) {
	if (uCloudDark <= 0.0) return 1.0;
	vec2 ground = at.xz + uSun.xz / max(uSun.y, 0.12) * (1200.0 - at.y);
	return 1.0 - uCloudDark * texture2D(uClouds, (ground + uCloudAt) / uCloudSpan).r;
}
${snowGlsl('cityNoise')}`;

export type Weathering = {
	/** How much water darkens it: plaster drinks, metal does not. */
	soak?: number;
	/** The smoothness of its wet film. */
	film?: number;
	/** Whether snow stays on it. */
	snow?: boolean;
	/** Extra GLSL before main and after the colour is known; it may read vCity, vUpward and uTime. */
	head?: string;
	colour?: string;
	rough?: string;
	glow?: string;
};

export function weathered<M extends MeshStandardMaterial>(material: M, w: Weathering = {}): M {
	const { soak = 0.35, film = 0.16, snow = true } = w;
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, shared);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 vCity;\nvarying vec3 vUpward;')
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vec4 cityAt = vec4(transformed, 1.0);
				vec3 cityUp = objectNormal;
				#ifdef USE_INSTANCING
					cityAt = instanceMatrix * cityAt;
					cityUp = mat3(instanceMatrix) * cityUp;
				#endif
				vCity = (modelMatrix * cityAt).xyz;
				vUpward = normalize(mat3(modelMatrix) * cityUp);`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${DECLARE}\n${w.head ?? ''}`)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				${w.colour ?? ''}
				// The noon sun takes thin snow off slopes that look south; a real snowfall covers them all.
				float southern = uSnow * 0.45 * max(normalize(vUpward).z, 0.0) * smoothstep(0.8, 0.3, uSnow);
				float cityLying = ${snow ? 'smoothstep(0.35, 0.8, normalize(vUpward).y)' : '0.0'}
					* snowLies(vCity.xz, length(fwidth(vCity.xz)), uSnow - southern);
				float citySoaked = uWet * (1.0 - cityLying);
				diffuseColor.rgb *= 1.0 - ${soak.toFixed(3)} * citySoaked;
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.93), cityLying);`
			)
			.replace(
				'#include <roughnessmap_fragment>',
				`#include <roughnessmap_fragment>
				${w.rough ?? ''}
				roughnessFactor = mix(roughnessFactor, ${film.toFixed(3)},
					citySoaked * smoothstep(0.2, 0.95, normalize(vUpward).y));
				roughnessFactor = mix(roughnessFactor, 0.95, cityLying);`
			)
			.replace(
				'#include <opaque_fragment>',
				`// A glint too bright for the picture's numbers shines through any fog and leaves black
				// blocks around it: light stays a number, and one that can be mixed.
				float citySum = outgoingLight.r + outgoingLight.g + outgoingLight.b;
				outgoingLight = isnan(citySum) || isinf(citySum) ? vec3(0.0) : min(outgoingLight, vec3(${GLINT}));
				#include <opaque_fragment>`
			)
			.replace(
				'#include <emissivemap_fragment>',
				`#include <emissivemap_fragment>\n${w.glow ?? ''}`
			)
			.replace(
				'#include <lights_fragment_end>',
				`#include <lights_fragment_end>
				float cityLit = cloudLight(vCity);
				reflectedLight.directDiffuse *= cityLit;
				reflectedLight.directSpecular *= cityLit;`
			);
	};
	// Two materials with different code must not share a program.
	material.customProgramCacheKey = () => JSON.stringify(w);
	return material;
}
