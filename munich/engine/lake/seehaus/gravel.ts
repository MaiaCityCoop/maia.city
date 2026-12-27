// Gravel as one sees it from a bench: single stones near by, the dents of shoes further off, worn
// soil between them, a ragged edge towards the grass.
import type { MeshStandardMaterial } from 'three';
import { material } from '../../materials';
import { also } from './skins';

/**
 * The stones, two centimetres and less, each with its own grey and its own slope. Further off one
 * picture point covers many of them; there cells grow with the distance, so the ground keeps its
 * grain at every range as it does on a photograph, and never flickers.
 */
const STONES = /* glsl */ `
vec2 stoneLean = vec2(0.0);
vec3 stoneCell(vec2 q) {
	vec2 cell = floor(q);
	return vec3(cityHash(cell), cityHash(cell + 31.0), cityHash(cell + 67.0));
}
/** Slopes and tone of cells of one size, their edges bent so no grid shows. */
vec3 grain(vec2 at, float size) {
	vec2 q = at / size;
	q += vec2(cityNoise(q * 0.9 + 3.0), cityNoise(q * 0.9 + 19.0)) * 1.3;
	vec3 a = stoneCell(q), b = stoneCell(q * mat2(0.8, 0.6, -0.6, 0.8) * 1.37 + 5.0);
	return vec3(a.xy + b.xy - 1.0, a.z + b.z - 1.0);
}
/** Hollows and heaps left by shoes. */
vec2 dents(vec2 at, float size) {
	vec2 q = at / size;
	float here = cityNoise(q);
	return vec2(cityNoise(q + vec2(0.2, 0.0)) - here, cityNoise(q + vec2(0.0, 0.2)) - here) / 0.2;
}
float stones(vec2 at) {
	vec2 dx = dFdx(at), dy = dFdy(at);
	float foot = max(length(dx), length(dy));
	// What lies flat before the eye keeps its grain across, as short dashes.
	float least = min(length(dx), length(dy));
	float point = sqrt(foot * max(least, foot * 0.12));
	vec2 turned = at * mat2(0.6, 0.8, -0.8, 0.6);
	stoneLean = dents(at, 0.41) * 0.05 * (1.0 - smoothstep(0.1, 0.4, foot))
		+ dents(turned, 0.19) * 0.06 * (1.0 - smoothstep(0.05, 0.2, foot))
		+ dents(at + 7.3, 0.08) * 0.07 * (1.0 - smoothstep(0.02, 0.08, foot));
	float few = 1.0 - smoothstep(0.007, 0.02, point);
	// Two sizes of cells, a doubling apart, fade into each other as the viewer walks.
	float level = max(log2(max(point, 0.0001) / 0.014), 0.0);
	float size = 0.014 * exp2(floor(level));
	vec3 cells = mix(grain(at, size), grain(at, size * 2.0), fract(level));
	float rest = 1.0 - few;
	float calm = 1.0 / (1.0 + level * 0.22);
	stoneLean += cells.xy * 0.6 * rest * calm;
	// Between the stones it is dark, on a few of them bright.
	float tone = 1.0 + (cells.z * 0.55 - 0.7 * smoothstep(0.25, 0.75, -cells.z)) * rest * calm;
	if (few <= 0.0) return tone;
	vec2 q = at / 0.021, cell = floor(q), nearest = vec2(0.0);
	float best = 9.0, luck = 0.0;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 c = cell + vec2(i, j);
		float own = cityHash(c);
		vec2 off = q - c - 0.5 - (vec2(cityHash(c + 17.0), cityHash(c + 41.0)) - 0.5) * 0.85;
		// Long stones and short ones, lying any way.
		float turn = own * 6.28;
		vec2 along = vec2(cos(turn), sin(turn));
		off += along * dot(off, along) * 0.45;
		float far = length(off) / (0.45 + 0.4 * cityHash(c + 5.0));
		if (far < best) { best = far; luck = own; nearest = off; }
	}
	float gap = smoothstep(0.85, 1.25, best);
	stoneLean += nearest * 0.9 * smoothstep(0.1, 0.8, best) * (1.0 - gap) * few;
	return tone * mix(1.0, (0.62 + 0.78 * luck) * (1.0 - 0.6 * gap), few);
}`;

/** Gravel trodden for years: paler on the ways, dark with dust of leaves between the tables. */
export function gravel(): MeshStandardMaterial {
	const m = material('gravel', {
		colour: 0x938c80,
		weather: {
			head: `varying float vRim;\n${STONES}`,
			colour: /* glsl */ `
				float broad = cityNoise(vCity.xz * 0.23) * 0.6 + cityNoise(vCity.xz * 0.9) * 0.4;
				float fine = cityNoise(vCity.xz * 5.0);
				// Counted from the garden's middle: thousands of metres in fine cells are more than a hash can tell apart.
				diffuseColor.rgb *= stones(vCity.xz - vec2(1676.0, -2545.0));
				// Trodden soil shows between the stones.
				vec3 soil = vec3(0.17, 0.135, 0.1) * (0.8 + 0.4 * fine);
				float bald = smoothstep(0.52, 0.8, broad + fine * 0.16);
				diffuseColor.rgb = mix(diffuseColor.rgb, soil, bald * 0.55);
				diffuseColor.rgb *= 0.84 + 0.3 * broad;
				if (vRim < cityNoise(vCity.xz * 1.7) * 0.6 + cityNoise(vCity.xz * 7.0) * 0.4) discard;`
		}
	});
	return also(m, 'trodden', (shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute float rim;\nvarying float vRim;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRim = rim;');
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <normal_fragment_maps>',
			`#include <normal_fragment_maps>
			normal = normalize(normal - (viewMatrix * vec4(stoneLean.x, 0.0, stoneLean.y, 0.0)).xyz
				* (1.0 - uSnow));`
		);
	});
}
