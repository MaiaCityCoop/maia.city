// Sun through the garden's chestnuts. The shadow maps know where a crown stands but not the gaps
// between its leaves, so a small map of all crowns is drawn once, and wherever the way to the sun
// goes through leaves, round flecks of light are laid into the shade. They rock with the wind.
import { DataTexture, LinearFilter, type MeshStandardMaterial, RedFormat } from 'three';
import { also } from '../../lake/seehaus/skins';
import { shared } from '../../surface';
import type { Trunk } from './plan';

/** The map of crowns: its corner in the city, metres it spans, points across. */
const [X0, Z0, SPAN, POINTS] = [1190, -1800, 192, 192];
/** 1 while there are leaves, 0 in winter; and how high over the city's zero the leaves are. */
export const leafy = { value: 1 };
const crowns = { value: null as DataTexture | null };
const above = { value: -5 };

/** Draws every crown into the map; a quarter of full brightness for each one overhead. */
export function shadeOf(trunks: readonly Trunk[], ground: number): DataTexture {
	const data = new Uint8Array(POINTS * POINTS);
	const step = SPAN / POINTS;
	for (const t of trunks) {
		const r = t.wide / 2;
		const [i0, j0] = [Math.floor((t.x - r - X0) / step), Math.floor((t.z - r - Z0) / step)];
		const n = Math.ceil((2 * r) / step) + 1;
		for (let j = Math.max(j0, 0); j <= Math.min(j0 + n, POINTS - 1); j++)
			for (let i = Math.max(i0, 0); i <= Math.min(i0 + n, POINTS - 1); i++) {
				const off = Math.hypot(X0 + (i + 0.5) * step - t.x, Z0 + (j + 0.5) * step - t.z);
				const part = Math.min(Math.max((r * 1.05 - off) / (r * 0.25), 0), 1);
				const at = j * POINTS + i;
				data[at] = Math.min(data[at]! + part * 63, 255);
			}
	}
	const texture = new DataTexture(data, POINTS, POINTS, RedFormat);
	texture.magFilter = texture.minFilter = LinearFilter;
	texture.needsUpdate = true;
	crowns.value = texture;
	above.value = ground + 7.5;
	return texture;
}

const UNDER = /* glsl */ `
uniform sampler2D uParkCrowns;
uniform float uParkLeaves;
uniform vec3 uParkSun;
varying float vParkGaps;
/** Chance of a gap on the way to the sun: 1 through a single crown, less through several. */
float parkGaps(vec3 at) {
	vec2 there = at.xz + uParkSun.xz / max(uParkSun.y, 0.14) * max(uParkLeaves - at.y, 0.0);
	vec2 uv = (there - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / ${SPAN.toFixed(1)};
	if (any(greaterThan(abs(uv - 0.5), vec2(0.5)))) return 0.0;
	float all = texture(uParkCrowns, uv).r * 4.0;
	return min(all, 1.0) / max(all * all, 1.0);
}`;

const FLECKS = /* glsl */ `
uniform float uParkSummer;
uniform vec3 uParkSun;
uniform float uParkLeaves;
varying float vParkGaps;
float parkFlecks(vec3 at) {
	float steep = max(uParkSun.y, 0.3);
	vec2 way = normalize(uParkSun.xz + 1e-5);
	// Counted from the garden's middle, or the hash would run out of digits.
	vec2 spot = at.xz - vec2(1262.0, -1692.0) + uParkSun.xz / max(uParkSun.y, 0.14) * (uParkLeaves - at.y);
	// Across the ray a gap's light is round; on the ground it is drawn out towards the sun.
	vec2 p = vec2(dot(spot, way) * steep, dot(spot, vec2(-way.y, way.x)));
	p += sin(uTime * vec2(1.1, 1.7) + p.yx * 2.3) * 0.012 * min(length(uWind), 4.0);
	float open = smoothstep(0.32, 0.72, cityNoise(p * 0.46 + 5.0) * 0.6 + cityNoise(p * 1.3 + 8.0) * 0.4);
	float patches = cityNoise(p * mat2(0.8, -0.6, 0.6, 0.8) / 0.31) * 0.55
		+ cityNoise(p * mat2(0.28, 0.96, -0.96, 0.28) / 0.15 + 4.0) * 0.3
		+ cityNoise(p * mat2(0.6, -0.8, 0.8, 0.6) / 0.07 + 9.0) * 0.15;
	float low = 0.74 - 0.27 * open;
	float sum = smoothstep(low, low + 0.16, patches);
	// Single gaps are round pictures of the sun.
	vec2 q = p / 0.27 + 7.7, cell = floor(q - 0.5);
	for (int j = 0; j < 4; j++) {
		vec2 c = cell + vec2(j & 1, j >> 1);
		float luck = cityHash(c + 3.0);
		if (luck > 0.1 + 0.3 * open) continue;
		vec2 own = vec2(cityHash(c + 11.0), cityHash(c + 29.0));
		float r = 0.12 + 0.7 * luck * fract(own.x * 7.0);
		float far = length(c + 0.5 + (own - 0.5) * 0.6 - q);
		sum += (0.35 + 0.65 * own.y) * (1.0 - smoothstep(r * 0.45, r + 0.1, far));
	}
	float foot = max(length(dFdx(at)), length(dFdy(at)));
	return mix(min(sum, 1.0), 0.17, smoothstep(0.2, 0.9, foot));
}`;

const ADDED = /* glsl */ `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
	if (vParkGaps > 0.01 && uParkSummer > 0.0) {
		vec3 parkFull = directionalLights[0].color * RECIPROCAL_PI * material.diffuseColor
			* max(dot(geometryNormal, directionalLights[0].direction), 0.0);
		// What the shadow map lets through already is not lit twice.
		float parkShut = 1.0 - clamp(reflectedLight.directDiffuse.g / max(parkFull.g, 1e-5), 0.0, 1.0);
		reflectedLight.directDiffuse += parkFull * parkShut * vParkGaps * uParkSummer * parkFlecks(vCity);
	}
#endif`;

/** Lets the flecks fall on a material; it must have been through weathered() before. */
export function dappled<M extends MeshStandardMaterial>(m: M): M {
	also(m, 'park dapple', (shader) => {
		Object.assign(shader.uniforms, {
			...{ uParkCrowns: crowns, uParkLeaves: above },
			...{ uParkSun: shared.uSun, uParkSummer: leafy }
		});
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${UNDER}`)
			.replace(
				'#include <worldpos_vertex>',
				'#include <worldpos_vertex>\nvParkGaps = parkGaps(vCity);'
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${FLECKS}\nvoid main() {`)
			.replace('#include <lights_fragment_end>', ADDED);
	});
	return m;
}
