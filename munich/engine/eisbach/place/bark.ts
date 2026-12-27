// The material of all that is round wood: furrowed bark with moss on the weather side, the smooth
// grey skin of hornbeam, bare roots polished by feet, thin twigs. It sways with the leaves.
import { MeshStandardMaterial } from 'three';
import { weathered } from '../../surface';
import { ZERO } from '../plan';
import { GRIT_GLSL, GRIT_NORMAL, gritOf } from './grit';
import { SHADE_GLSL, stone } from './stone';

const HEAD = /* glsl */ `
varying vec4 vLookB;
varying vec2 vBark;
varying vec3 vOutB;
uniform float uLeafy;
${GRIT_GLSL}
float solidLight = 1.0;
float solidRough = 0.92;
`;

const COLOUR = /* glsl */ `
	int kind = int(vLookB.z + 0.5);
	vec3 outward = normalize(vOutB);
	vec3 right = normalize(vec3(-outward.z, 0.001, outward.x));
	vec3 up = cross(right, outward);
	float patch_ = cityNoise(vBark * vec2(1.1, 0.5) + vCity.xz * 0.2);
	vec3 made;
	if (kind == 0) {
		vec4 t = grit(vBark / vec2(1.1, 1.5), ${gritOf('bark')}.0, right, up, 0.8);
		// Close by each ridge is a stack of small scales.
		vec4 fine = grit(vBark * vec2(3.1, 1.7) + 0.37, ${gritOf('bark')}.0, right, up, 0.55);
		vec4 dust = grit(vBark * vec2(2.3, 5.9), ${gritOf('concrete')}.0, right, up, 0.35);
		made = mix(vec3(0.02, 0.013, 0.009), vec3(0.215, 0.163, 0.122), t.a * 0.7 + fine.a * 0.3)
			* (0.6 + 0.6 * patch_) * (0.55 + 0.8 * dust.r);
	} else if (kind == 1) {
		vec4 t = grit(vBark / vec2(1.3, 0.7), ${gritOf('concrete')}.0, right, up, 0.45);
		// Grey skin with dark upright bands and pale patches of lichen.
		float band = cityNoise(vBark * vec2(9.0, 0.7));
		made = vec3(0.34, 0.31, 0.235) * (0.4 + 0.6 * t.r + 0.3 * patch_) * (0.6 + 0.6 * smoothstep(0.3, 0.7, band));
		made = mix(made, vec3(0.42, 0.42, 0.36), 0.5 * smoothstep(0.66, 0.8, cityNoise(vBark * 6.0 + 3.0)));
	} else if (kind == 2) {
		vec4 t = grit(vBark * vec2(2.2, 1.1), ${gritOf('bark')}.0, right, up, 0.7);
		made = mix(vec3(0.06, 0.04, 0.028), vec3(0.34, 0.24, 0.165), t.a) * (0.7 + 0.5 * patch_);
	} else made = vec3(0.06, 0.05, 0.04) * (0.7 + 0.6 * patch_);
	// Moss and algae: thick at the foot, on the side the rain comes from, and where a limb lies.
	float high = vCity.y - (${ZERO.toFixed(3)});
	float side = 0.5 + 0.5 * dot(outward, normalize(vec3(-0.75, 0.35, -0.35)));
	float moss = vLookB.y * smoothstep(0.42, 0.8, side * 0.6 + 0.45 * cityNoise(vBark * vec2(5.0, 1.6))
		+ 0.3 * exp(-max(high - 1.5, 0.0) * 0.5) - 0.12);
	made = mix(made, vec3(0.055, 0.068, 0.016) * (0.45 + 1.1 * cityNoise(vBark * 23.0)), moss * 0.72);
	diffuseColor.rgb = made;
	solidLight = mix(1.0 - (1.0 - vLookB.x) * 0.4, vLookB.x, uLeafy);
`;

export function barkMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.92 });
	weathered(material, {
		...{ soak: 0.45, film: 0.35, head: HEAD, colour: COLOUR },
		rough: 'roughnessFactor = solidRough;'
	});
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, stone);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				`#include <common>
				attribute vec4 look;
				varying vec4 vLookB;
				varying vec2 vBark;
				varying vec3 vOutB;
				uniform float uTime;
				uniform vec2 uWind;`
			)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				vLookB = vec4(look.xy / 255.0, look.z, look.w / 255.0);
				vBark = uv;
				vOutB = normal;
				{
					// The same nod as the leaves have that hang on it.
					float speed = min(length(uWind), 16.0);
					vec2 to = uWind / max(length(uWind), 0.01);
					float sway = vLookB.w * speed * 0.004 * clamp(position.y + 8.0, 0.0, 14.0);
					transformed.xz += to * sway * sin(uTime * 0.9 + position.x * 0.35 + position.z * 0.21);
				}`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${GRIT_NORMAL}`)
			.replace('#include <aomap_fragment>', SHADE_GLSL);
	};
	material.defines = { ...material.defines, USE_UV: '' };
	material.customProgramCacheKey = () => 'eisbach-bark';
	return material;
}
