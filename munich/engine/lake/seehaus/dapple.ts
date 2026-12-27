// Sun through chestnut leaves. The shadow maps know where a crown stands, but the gaps between its
// leaves are far smaller than their pixels, so under trees the ground came out evenly dark. Every
// gap throws a small round picture of the sun; here those flecks are laid over what lies in the
// shade of the garden's crowns, longer the lower the sun, and rocking with the leaves.
import { type MeshStandardMaterial, Vector4 } from 'three';
import { shared } from '../../surface';
import { also } from './skins';
import { SEEHAUS_TREES } from './trees';

/** 1 while there are leaves, 0 in winter. */
export const leafy = { value: 1 };
const crowns = {
	value: SEEHAUS_TREES.map((t) => new Vector4(t.x, t.z, t.wide / 2, t.tall * 0.55))
};
/** Metres from the city's zero to the gravel, near enough for where a ray meets the leaves. */
const GROUND = -19.1;

const UNDER = /* glsl */ `
uniform vec4 uCrowns[${SEEHAUS_TREES.length}];
uniform vec3 uSun;
varying float vGaps;
/** Chance of a gap on the way to the sun: 1 through a single crown, less through several. */
float gapsOver(vec3 at) {
	vec2 way = uSun.xz / max(uSun.y, 0.14);
	float all = 0.0;
	for (int i = 0; i < ${SEEHAUS_TREES.length}; i++) {
		vec4 c = uCrowns[i];
		vec2 there = at.xz + way * (c.w + ${GROUND.toFixed(1)} - at.y);
		all += 1.0 - smoothstep(c.z * 0.8, c.z * 1.05, distance(there, c.xy));
	}
	return min(all, 1.0) / max(all * all, 1.0);
}`;

const FLECKS = /* glsl */ `
uniform float uLeaves;
varying float vGaps;
float sunFlecks(vec3 at) {
	float steep = max(uSun.y, 0.3);
	vec2 way = normalize(uSun.xz + 1e-5);
	// Counted from the garden's middle, or the hash would run out of digits.
	vec2 spot = at.xz - vec2(1676.0, -2545.0) + uSun.xz / max(uSun.y, 0.14) * (${(GROUND + 6.5).toFixed(1)} - at.y);
	// Across the ray a gap's light is round; on the ground it is drawn out towards the sun.
	vec2 p = vec2(dot(spot, way) * steep, dot(spot, vec2(-way.y, way.x)));
	p += sin(uTime * vec2(1.1, 1.7) + p.yx * 2.3) * 0.012 * min(length(uWind), 4.0);
	float open = smoothstep(0.3, 0.75, cityNoise(p * 0.7 + 5.0) * 0.65 + cityNoise(p * 1.9 + 8.0) * 0.35);
	// Many gaps run into each other to patches with ragged edges.
	float patches = cityNoise(p * mat2(0.8, -0.6, 0.6, 0.8) / 0.24) * 0.52
		+ cityNoise(p * mat2(0.28, 0.96, -0.96, 0.28) / 0.125 + 4.0) * 0.32
		+ cityNoise(p * mat2(0.6, -0.8, 0.8, 0.6) / 0.066 + 9.0) * 0.16;
	float low = 0.76 - 0.27 * open;
	float sum = smoothstep(low, low + 0.18, patches);
	// Single gaps are round pictures of the sun.
	vec2 q = p / 0.24 + 7.7, cell = floor(q - 0.5);
	for (int j = 0; j < 4; j++) {
		vec2 c = cell + vec2(j & 1, j >> 1);
		float luck = cityHash(c + 3.0);
		if (luck > 0.12 + 0.3 * open) continue;
		vec2 own = vec2(cityHash(c + 11.0), cityHash(c + 29.0));
		float r = 0.1 + 0.74 * luck * fract(own.x * 7.0);
		float far = length(c + 0.5 + (own - 0.5) * 0.6 - q);
		sum += (0.35 + 0.65 * own.y) * (1.0 - smoothstep(r * 0.45, r + 0.1, far));
	}
	float foot = max(length(dFdx(at)), length(dFdy(at)));
	return mix(min(sum, 1.0), 0.14, smoothstep(0.15, 0.6, foot));
}`;

const ADDED = /* glsl */ `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
	if (vGaps > 0.01 && uLeaves > 0.0) {
		vec3 full = directionalLights[0].color * RECIPROCAL_PI * material.diffuseColor
			* max(dot(geometryNormal, directionalLights[0].direction), 0.0);
		// What the shadow map lets through already is not lit twice.
		float shut = 1.0 - clamp(reflectedLight.directDiffuse.g / max(full.g, 1e-5), 0.0, 1.0);
		reflectedLight.directDiffuse += full * shut * vGaps * uLeaves * sunFlecks(vCity);
	}
#endif`;

/** Lets the flecks fall on a material; it must have been through weathered() before. */
export function dappled(m: MeshStandardMaterial): MeshStandardMaterial {
	return also(m, 'dappled', (shader) => {
		Object.assign(shader.uniforms, { uCrowns: crowns, uSun: shared.uSun, uLeaves: leafy });
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${UNDER}`)
			.replace(
				'#include <worldpos_vertex>',
				'#include <worldpos_vertex>\nvGaps = gapsOver(vCity);'
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${FLECKS}\nvoid main() {`)
			.replace('#include <lights_fragment_end>', ADDED);
	});
}
