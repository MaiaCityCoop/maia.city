// What a beer garden stands on: fine gravel trodden into the soil by a million shoes, pale where
// people walk, dark with dust and leaves where nobody does, and strewn with what the chestnuts
// drop in every month.
import type { MeshStandardMaterial } from 'three';
import type { Season } from '../../../film/types';
import { also } from '../../lake/seehaus/skins';
import { material } from '../../materials';
import { MIDDLE } from '../site';
import { dappled } from './dapple';

/** Share of the ground's cells with a leaf in them, and how brown they are. */
const FALLEN: Record<Season, readonly [number, number]> = {
	spring: [0.0005, 0.8],
	summer: [0.0003, 0.55],
	autumn: [1.05, 0.45],
	winter: [0.14, 1]
};
export const fallen = { value: [...FALLEN.summer] };
export const strew = (season: Season): void => {
	fallen.value = [...FALLEN[season]];
};

/**
 * Where a layer of stones ends: towards the edge the grains lie ever further apart, until only
 * grass is left. From afar, where nobody can tell one
 * grain from the next, the edge is a soft wavy line.
 */
export const thinning = (at: string, foot: string): string => /* glsl */ `{
	float wander = cityNoise(${at} * 1.7) * 0.5 + cityNoise(${at} * 6.1 + 3.0) * 0.5 - 0.5;
	float held = smoothstep(0.12, 0.88, vRim + 0.55 * wander);
	float grain = cityNoise(${at} * 37.0) * 0.55 + cityNoise(${at} * mat2(0.8, 0.6, -0.6, 0.8) * 91.0) * 0.45;
	grain = mix(smoothstep(0.22, 0.78, grain), 0.5, smoothstep(0.01, 0.04, ${foot}));
	if (held <= grain * 0.98 + 0.01) discard;
}`;

const TRODDEN = /* glsl */ `
	// Counted from the garden's middle: a hash runs out of digits kilometres from zero.
	vec2 gravelAt = vCity.xz - vec2(${MIDDLE[0].toFixed(1)}, ${MIDDLE[1].toFixed(1)});
	float broad = cityNoise(gravelAt * 0.19) * 0.6 + cityNoise(gravelAt * 0.83 + 7.0) * 0.4;
	float fine = cityNoise(gravelAt * 4.1) * 0.6 + cityNoise(gravelAt * 11.0) * 0.4;
	float gravelFoot = max(length(dFdx(gravelAt)), length(dFdy(gravelAt)));
	// Soil and sand between the stones, more of it where many walk.
	float bald = smoothstep(0.42, 0.78, broad * 0.7 + fine * 0.42);
	vec3 dust = vec3(0.3, 0.262, 0.2) * (0.75 + 0.5 * fine);
	diffuseColor.rgb = mix(diffuseColor.rgb, dust, 0.22 + 0.42 * bald);
	diffuseColor.rgb *= 0.78 + 0.42 * broad;
	// Single larger stones, pale and dark, as far as one can tell them apart.
	vec2 pebble = gravelAt / 0.034;
	vec2 stone = floor(pebble);
	float luck = cityHash(stone);
	vec2 gravelOff = fract(pebble) - 0.3 - 0.4 * vec2(cityHash(stone + 7.0), cityHash(stone + 19.0));
	float round_ = 1.0 - smoothstep(0.16, 0.3, length(gravelOff * vec2(1.0, 1.3)));
	float close = 1.0 - smoothstep(0.008, 0.024, gravelFoot);
	diffuseColor.rgb *= 1.0 + (step(0.82, luck) * 0.34 - step(luck, 0.16) * 0.34) * round_ * close;
	${thinning('gravelAt', 'gravelFoot')}`;

/** Leaves of the chestnuts: five or seven fingers in a hand, dropped any way round. */
const LITTER = /* glsl */ `
uniform vec2 uFallen;
vec4 leafAt(vec2 at, float size, float share) {
	vec2 q = at / size, cell = floor(q);
	vec4 found = vec4(0.0);
	for (int j = 0; j < 9; j++) {
		vec2 c = cell + vec2(j % 3 - 1, j / 3 - 1);
		float luck = cityHash(c + 13.0);
		if (luck > share) continue;
		vec2 off = q - c - vec2(cityHash(c + 1.0), cityHash(c + 5.0));
		float turn = 6.283 * cityHash(c + 9.0);
		off = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * off;
		// Dry leaves curl up: one sees them from the side as often as flat.
		float curl = cityHash(c + 27.0);
		off.y *= 1.0 + 2.6 * curl * curl;
		float a = atan(off.y, off.x), far = length(off);
		// Five to seven fingers, no two of them equally long, some broken off.
		float lobes = 5.0 + floor(cityHash(c + 41.0) * 2.99);
		float fingers = 0.5 + 0.5 * cos(a * lobes);
		float each = mod(floor(a * lobes / 6.283 + 0.5), lobes);
		float edge = (0.13 + 0.37 * pow(fingers, 0.8)) * (0.42 + 0.58 * sqrt(cityHash(c * 1.7 + each)));
		edge *= 0.8 + 0.8 * cityHash(c + 21.0);
		float in_ = 1.0 - smoothstep(edge * 0.8, edge, far);
		if (in_ > found.a) found = vec4(luck / share, cityHash(c + 33.0), fingers, in_);
	}
	return found;
}`;

const LIE = /* glsl */ `{
	vec3 unlittered = diffuseColor.rgb;
	// The wind sweeps them together in some places and leaves others bare.
	float swept = smoothstep(0.25, 0.75, cityNoise(gravelAt * 0.35) * 0.6 + cityNoise(gravelAt * 1.4) * 0.4);
	float litterShare = uFallen.x * (0.35 + 1.1 * swept);
	vec3 litterHue = mix(vec3(0.27, 0.15, 0.045), vec3(0.12, 0.07, 0.035), uFallen.y);
	vec3 gold = vec3(0.4, 0.24, 0.05);
	// Far away leaves are a tone, as much of it as the leaves near by cover, and a little more since
	// one looks at them from the side. In between one goes over into the other.
	float blur = smoothstep(0.025, 0.08, gravelFoot);
	vec3 strewn = unlittered;
	if (blur < 1.0) {
		vec4 leaf = leafAt(gravelAt, 0.13, litterShare);
		vec4 under = leafAt(gravelAt + 3.7, 0.105, litterShare * 0.8);
		strewn = mix(strewn, litterHue * (0.4 + 0.6 * under.y), under.a);
		vec3 top = mix(litterHue, gold, leaf.y * leaf.y * (1.0 - uFallen.y * 0.9));
		strewn *= 1.0 - 0.3 * smoothstep(0.0, 0.5, leaf.a);
		strewn = mix(strewn, top * (0.5 + 0.6 * leaf.x) * (0.8 + 0.3 * leaf.z), leaf.a);
	}
	if (blur > 0.0) {
		float cover = 0.27 * min(litterShare, 1.0);
		vec3 tone = mix(unlittered, litterHue * 0.7, cover * 0.8) * (1.0 - 0.05 * cover);
		vec3 tops = mix(litterHue, gold, 0.33 * (1.0 - uFallen.y * 0.9)) * 0.81;
		strewn = mix(strewn, mix(tone, tops, cover), blur);
	}
	diffuseColor.rgb = strewn;
	// Snow has fallen on them already.
	diffuseColor.rgb = mix(diffuseColor.rgb, unlittered, cityLying);
}`;

/** The whole sheet; its shape brings `rim`, 1 inside and 0 where the grass begins. */
export function gravel(): MeshStandardMaterial {
	const m = material('gravel', {
		colour: 0x9c927f,
		bumps: 0.8,
		weather: { soak: 0.45, head: 'varying float vRim;', colour: TRODDEN }
	});
	const rimmed = also(m, 'park gravel', (shader) => {
		shader.uniforms.uFallen = fallen;
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute float rim;\nvarying float vRim;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim;');
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${LITTER}\nvoid main() {`)
			.replace('#include <roughnessmap_fragment>', `${LIE}\n#include <roughnessmap_fragment>`);
	});
	return dappled(rimmed);
}
