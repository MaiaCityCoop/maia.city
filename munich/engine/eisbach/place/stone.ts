// The material of all that is built here: old concrete with run-off, moss and a split, weathered
// stone, wet timber, worn kerbs, rusty and painted steel, and plain walls far behind. What stands
// near the water is dark and shines up to the line the spray reaches.
import { type DataArrayTexture, MeshStandardMaterial } from 'three';
import { weathered } from '../../surface';
import { WALL, ZERO } from '../plan';
import { GRIT_GLSL, GRIT_NORMAL, gritOf } from './grit';
import { STUFF } from './solid';

export const stone = {
	uGrit: { value: null as DataArrayTexture | null },
	uLeafy: { value: 1 },
	/** Leaves lying on every ledge in autumn. */
	uFallen: { value: 0 },
	uThrough: { value: 0 }
};

const is = (name: keyof typeof STUFF) => `kind == ${STUFF[name]}`;

const HEAD = /* glsl */ `
varying vec3 vTintS;
varying vec4 vLookS;
varying vec2 vGrain;
varying vec3 vOut;
uniform float uLeafy, uFallen;
${GRIT_GLSL}
float solidLight = 1.0;
float solidRough = 0.9;
float soft(vec2 p) { return cityNoise(p) * 0.6 + cityNoise(p * 2.7 + 9.0) * 0.28 + cityNoise(p * 7.1) * 0.12; }
/** Metres to a line of four corners: the split in the wall. */
float toLine(vec2 p, vec2 a, vec2 b) {
	vec2 d = b - a;
	return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0));
}
float split(vec2 p) {
	vec2 q = p + (vec2(cityNoise(p * 9.0), cityNoise(p * 9.0 + 7.0)) - 0.5) * 0.07;
	float d = min(toLine(q, vec2(0.0, 0.5), vec2(0.3, 0.62)), toLine(q, vec2(0.3, 0.62), vec2(0.55, 0.95)));
	d = min(d, toLine(q, vec2(0.55, 0.95), vec2(0.9, 0.86)));
	return min(d, toLine(q, vec2(0.9, 0.86), vec2(1.5, 0.98)));
}
vec3 concrete(vec3 base, float h, vec3 right, vec3 up, float seed) {
	vec2 g = vGrain + seed;
	vec4 t = grit(g / 1.4, ${gritOf('concrete')}.0, right, up, 0.5);
	vec4 fine = grit(g * 2.1, ${gritOf('concrete')}.0, right, up, 0.6);
	vec3 c = base * (0.4 + 0.75 * t.r + 0.9 * (fine.a - 0.6)) * (0.8 + 0.4 * cityNoise(g * vec2(23.0, 5.0)));
	float side = 1.0 - abs(vOut.y);
	// Boards of the old mould: a thin line every half metre, and an upright one now and then.
	float level = abs(fract(h / 0.52 + 0.02 * soft(g)) - 0.5) * 0.52;
	c *= 1.0 - 0.4 * side * smoothstep(0.249, 0.256, level) * step(0.35, cityNoise(vec2(floor(h / 0.52), g.x * 0.6)));
	// Rain has run down here for eighty years: black, then a few pale tracks of lime.
	float under = clamp((${WALL.top.toFixed(2)} - h) * 0.8, 0.0, 1.0);
	float black = smoothstep(0.42, 0.8, soft(vec2(g.x * 2.6, h * 0.16)))
		* (0.35 + 0.65 * smoothstep(0.3, 0.7, soft(vec2(g.x * 9.0, h * 0.5 + 4.0))));
	c *= mix(1.0, 0.3, black * side * under);
	c *= 1.15 + 0.7 * soft(g * vec2(1.6, 0.9) + 60.0);
	float lime = smoothstep(0.7, 0.86, cityNoise(vec2(g.x * 3.7 + 31.0, h * 0.25)));
	c = mix(c, c * 1.55 + 0.01, lime * side * 0.6 * smoothstep(0.35, 0.65, soft(g * 2.0)));
	// Green where it stays damp, deepest low down and below every ledge.
	float damp = smoothstep(0.38, 0.68, soft(g * 0.8 + 3.0) + 0.16 * (1.6 - h) * side);
	c = mix(c, vec3(0.052, 0.056, 0.011) * (0.4 + t.r + fine.a * 0.3), damp * 0.8);
	c = mix(c, vec3(0.075, 0.1, 0.02), smoothstep(0.62, 0.78, soft(g * 5.0) * 0.6 + damp * 0.35) * 0.6);
	return c;
}
vec3 ashlar(vec3 base, float h, vec3 right, vec3 up) {
	vec2 g = vGrain;
	float row = floor(h / 0.44);
	vec2 cell = vec2(g.x / 0.95 + 0.5 * mod(row, 2.0), h / 0.44);
	vec2 in_ = abs(fract(cell) - 0.5) * vec2(0.95, 0.44);
	float side = 1.0 - abs(vOut.y);
	float joint = max(smoothstep(0.462, 0.473, in_.x), smoothstep(0.209, 0.218, in_.y)) * side;
	float own = cityHash(floor(cell) + 3.0);
	vec4 t = grit(g / 1.7 + own, ${gritOf('concrete')}.0, right, up, 0.8);
	vec4 fine = grit(g * 1.9, ${gritOf('concrete')}.0, right, up, 0.4);
	vec3 c = base * (0.4 + 0.7 * t.r + 0.3 * own + 0.3 * (fine.a - 0.5));
	c *= 1.0 - 0.45 * joint;
	// Soot and algae hang below the cornice; where water runs over it the stone is washed pale.
	float crust = smoothstep(0.36, 0.7, soft(vec2(g.x * 1.1, h * 0.35)) + 0.12);
	c *= mix(1.0, 0.42, crust);
	float washed = smoothstep(0.6, 0.8, cityNoise(vec2(g.x * 2.1 + 5.0, h * 0.18))) * side;
	c = mix(c, base * 1.15 * (0.7 + 0.4 * fine.r), washed * 0.6);
	float moss = smoothstep(0.5, 0.75, soft(g * 1.9 + 8.0) * 0.7 + 0.35 * smoothstep(0.2, 0.9, vOut.y)
		+ 0.12 * smoothstep(1.6, 0.4, h));
	return mix(c, vec3(0.05, 0.062, 0.016) * (0.5 + t.r), moss * 0.7);
}
vec3 timber(vec3 base, vec3 right, vec3 up, float seed) {
	vec2 g = vGrain + seed * 3.0;
	float grain = soft(vec2(g.x * 1.3, g.y * 46.0)), wide = soft(vec2(g.x * 0.5, g.y * 11.0));
	float crack = smoothstep(0.71, 0.8, cityNoise(vec2(g.x * 0.9, g.y * 60.0)));
	vec4 t = grit(g * vec2(0.4, 2.4), ${gritOf('concrete')}.0, right, up, 0.35);
	return base * (0.35 + 0.8 * grain * wide * 2.0 + 0.3 * seed) * (0.7 + 0.5 * t.r) * (1.0 - 0.6 * crack);
}
/** Rows of windows, for houses one only sees between trunks. */
vec3 windows(vec3 base, vec2 cell, vec2 size, float h) {
	vec2 in_ = abs(fract(vec2(vGrain.x, h) / cell) - 0.5) * cell;
	float glass = step(in_.x, size.x * 0.5) * step(in_.y, size.y * 0.5);
	float frame = step(in_.x, size.x * 0.5 + 0.12) * step(in_.y, size.y * 0.5 + 0.12) - glass;
	float own = cityHash(floor(vec2(vGrain.x, h) / cell));
	solidRough = mix(0.85, 0.12, glass);
	return mix(base * (1.0 + 0.35 * frame), vec3(0.03, 0.035, 0.04) + 0.1 * step(0.75, own), glass);
}
vec3 built(int kind, vec3 base, float h, vec3 right, vec3 up) {
	float seed = vLookS.w;
	if (${is('concrete')}) return concrete(base, h, right, up, 0.0);
	if (${is('kerb')}) return concrete(base, 1.0 + 0.6 * h, right, up, 5.0);
	if (${is('stone')}) return ashlar(base, h, right, up);
	if (${is('timber')}) return timber(base, right, up, seed);
	if (${is('lath')}) {
		float grain = soft(vec2(vGrain.x * 60.0 + seed * 40.0, h * 1.5));
		return base * (0.45 + 0.9 * grain) * (0.75 + 0.5 * cityNoise(vec2(seed * 90.0, h * 2.0)));
	}
	if (${is('steel')}) {
		float rust = smoothstep(0.45, 0.75, soft(vGrain * vec2(6.0, 22.0) + seed * 30.0));
		solidRough = mix(0.42, 0.85, rust);
		return mix(base, vec3(0.085, 0.036, 0.015), rust * 0.65);
	}
	if (${is('lime')}) {
		float course = smoothstep(0.42, 0.44, abs(fract(h / 0.9) - 0.5));
		vec3 c = base * (0.8 + 0.4 * soft(vec2(vGrain.x * 0.5, h * 0.3))) * (1.0 - 0.45 * course);
		vec2 door = abs(vec2(fract(vGrain.x / 9.0) - 0.5, 0.0)) * 9.0;
		return h > 3.4 && h < 6.6 && door.x < 1.1 ? c * (door.x > 0.85 || h > 6.3 ? 1.2 : 0.35) : c;
	}
	if (${is('office')}) return windows(base, vec2(2.1, 3.1), vec2(1.5, 1.7), h - 0.6);
	if (${is('plaster')}) return windows(base, vec2(3.0, 3.6), vec2(1.2, 2.1), h - 1.2);
	if (${is('brick')}) {
		vec2 b = vec2(vGrain.x / 0.25, h / 0.077);
		vec2 at = abs(fract(b + vec2(0.5 * mod(floor(b.y), 2.0), 0.0)) - 0.5);
		vec3 c = base * (0.7 + 0.5 * cityHash(floor(b))) * (at.x > 0.47 || at.y > 0.42 ? 1.35 : 1.0);
		// A white frame with a door or a window every two metres.
		vec2 door = abs(vec2(fract(vGrain.x / 2.1) - 0.5, 0.0)) * 2.1;
		return h > 2.0 && h < 4.0 && door.x < 0.46 ? (door.x > 0.38 || h > 3.9 ? vec3(0.5, 0.48, 0.43) : vec3(0.05, 0.035, 0.028)) : c;
	}
	if (${is('grove')}) {
		vec2 g = vGrain;
		float heap = soft(g * 0.35) * 0.6 + soft(g * 1.7) * 0.4 + 0.25 * (cityNoise(g * 5.0) - 0.5);
		vec3 c = mix(base, vec3(0.05, 0.032, 0.016), 1.0 - uLeafy) * smoothstep(0.32, 0.75, heap) * 1.6;
		return c * smoothstep(0.0, 5.0, h);
	}
	if (${is('paving')}) {
		// Slabs of granite as in the street, each a shade of its own, with sand in the joints.
		vec2 cell = vec2(vGrain.x / 0.98, vGrain.y / 0.62);
		cell.x += 0.37 * mod(floor(cell.y), 3.0);
		vec2 rim = (0.5 - abs(fract(cell) - 0.5)) * vec2(0.98, 0.62);
		vec4 t = grit(vGrain / 1.3, ${gritOf('concrete')}.0, right, up, 0.3);
		float own = cityHash(floor(cell) + 7.0);
		return base * (0.62 + 0.3 * t.r + 0.24 * own + 0.12 * soft(vGrain * 0.4))
			* mix(0.6 + 0.35 * smoothstep(0.004, 0.03, length(fwidth(vGrain))), 1.0, smoothstep(0.003, 0.01 + 0.5 * length(fwidth(vGrain)), min(rim.x, rim.y)));
	}
	if (${is('gloss')}) { solidRough = 0.22; return base * (0.88 + 0.2 * soft(vGrain * 6.0)); }
	return base * (0.8 + 0.4 * soft(vGrain * 9.0));
}
`;

const COLOUR = /* glsl */ `
	int kind = int(vLookS.x + 0.5);
	float h = vCity.y - (${ZERO.toFixed(3)});
	vec3 outward = normalize(vOut);
	vec3 right = abs(outward.y) > 0.8 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(outward.z, 0.0, -outward.x));
	vec3 up = cross(outward, right);
	vec3 made = built(kind, vTintS * vTintS, h, right, up);
	if (${is('concrete')}) {
		// The split runs over the thick foot from its end towards the bridge, and up the end block.
		vec2 spot = vec2(-678.3 - vCity.z, h);
		spot.x = -spot.x;
		float gap = vOut.x < -0.7 ? split(spot) : 9.0;
		gap = min(gap, vOut.x < -0.2 ? min(toLine(spot + 0.03 * cityNoise(spot * 11.0), vec2(-0.1, 1.33), vec2(-0.42, 1.72)),
			toLine(spot, vec2(-0.42, 1.72), vec2(-0.5, 2.0))) : 9.0);
		made *= 1.0 - 0.75 * smoothstep(0.014, 0.003, gap) - 0.3 * smoothstep(0.1, 0.0, gap);
	}
	// Spray keeps everything near the stream wet; above it a dark line stays for the dry days.
	float near = vLookS.z;
	float line_ = 0.62 + 0.3 * (cityNoise(vCity.xz * 1.7) - 0.5) + 0.12 * cityNoise(vec2(vGrain.x * 8.0, 3.0));
	float soaked = max(near * (0.55 + 0.45 * cityNoise(vCity.xz * 2.3 + 4.0)),
		(kind <= 3 ? 1.0 : 0.0) * (1.0 - smoothstep(line_ - 0.22, line_ + 0.1, h)));
	made *= mix(1.0, 0.36, soaked);
	solidRough = mix(solidRough, 0.2 + 0.25 * cityNoise(vCity.xz * 5.0), soaked * step(float(kind), 3.5));
	gritLean *= mix(1.0, 0.5, soaked);
	// Leaves stay lying on ledges, wet ones longest.
	float lies = uFallen * smoothstep(0.75, 0.95, outward.y) * step(float(kind), 3.5) * step(h, 3.0);
	vec2 cell = vCity.xz * 7.0;
	float leaf_ = step(0.72, cityHash(floor(cell))) * step(length(fract(cell) - 0.5), 0.36);
	made = mix(made, vec3(0.17, 0.075, 0.02) * (0.5 + cityHash(floor(cell) + 2.0)), lies * leaf_);
	diffuseColor.rgb = made;
	solidLight = mix(1.0 - (1.0 - vLookS.y) * 0.45, vLookS.y, uLeafy);
	if (vLookS.y < 0.002) diffuseColor.rgb = vec3(0.0);
`;

export function stoneMaterial(): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ roughness: 0.9 });
	weathered(material, {
		soak: 0.4,
		film: 0.14,
		head: HEAD,
		colour: COLOUR,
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
				attribute vec4 tint;
				attribute vec4 look;
				attribute vec2 grain;
				varying vec3 vTintS;
				varying vec4 vLookS;
				varying vec2 vGrain;
				varying vec3 vOut;`
			)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				vTintS = tint.rgb;
				vLookS = vec4(look.x, look.yzw / 255.0);
				vGrain = grain;
				vOut = normal;`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${GRIT_NORMAL}`)
			.replace('#include <aomap_fragment>', SHADE_GLSL);
	};
	material.customProgramCacheKey = () => 'eisbach-stone';
	return material;
}

/** Light of the sky that finds its way through the crowns, for every solid thing below them. */
export const SHADE_GLSL = /* glsl */ `
	// What comes down between leaves has been through leaves: less blue, dimmer.
	reflectedLight.indirectDiffuse *= (0.25 + 0.75 * solidLight) * (1.0 + uThrough * (1.0 - solidLight))
		* mix(vec3(1.05, 1.0, 0.77), vec3(1.0), smoothstep(0.3, 1.0, solidLight));
	reflectedLight.indirectSpecular *= 0.06 + 0.94 * solidLight * solidLight;
`;
