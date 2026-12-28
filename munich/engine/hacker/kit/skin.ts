// What the bridge and everything round it is made of, in one material: old paint over iron with
// its rivets, rust and scratches; worn stone; concrete with the marks of its boards; asphalt;
// rails polished by wheels. The corners say which (form.ts).
import { MeshStandardMaterial } from 'three';
import { weathered } from '../../surface';
import { FACE_GLSL, KINDS } from './form';

const is = (...names: (typeof KINDS)[number][]) =>
	names.map((n) => `kind == ${KINDS.indexOf(n)}`).join(' || ');

const HEAD = /* glsl */ `
varying vec4 vFace;
varying vec4 vTint;
uniform float uLit;
/** Height of the face over its plane, in millimetres, told to the light further down. */
float hackerHigh;
float hackerMetal;
float speck(vec2 p) { return cityHash(floor(p)); }
/** A dome of 21 mm in a row along each edge of a plate: x the dome, y the shade round its foot. */
vec2 rivetAt(vec2 at, float half_, int rows) {
	vec2 best = vec2(0.0);
	for (int r = 0; r < rows; r++) {
		float row = half_ - 0.034 - float(r) * 0.075;
		if (row < 0.012) break;
		float along = at.x + float(r) * 0.045;
		vec2 off = vec2((fract(along / 0.09) - 0.5) * 0.09, abs(at.y) - row);
		float far = length(off);
		best = max(best, vec2(1.0 - smoothstep(0.0065, 0.0125, far), 1.0 - smoothstep(0.011, 0.021, far)));
	}
	return best;
}`;

/** Stickers at the height of a hand, half scratched off again, and scratches: nothing one could read. */
const STUCK = /* glsl */ `
vec3 stuck(vec3 paint, vec2 face, vec3 here, float pixel) {
	if (vFace.z < 0.06 || vCity.y < 3.6 || vCity.y > 6.0) return paint;
	float place_ = floor(here.z / 9.0) * 5.0 + floor(here.x / 4.0) * 11.0;
	vec2 grid = vec2(0.24, 0.17);
	vec2 cell = floor(face / grid);
	float luck = cityHash(cell + place_);
	if (luck > 0.925 && pixel < 0.02) {
		float a = cityHash(cell + place_ + 3.0), b = cityHash(cell + place_ + 8.0);
		float turn = (a - 0.5) * 0.5;
		vec2 off = (fract(face / grid) - 0.5) * grid - (vec2(a, b) - 0.5) * vec2(0.08, 0.05);
		off = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * off;
		vec2 half_ = vec2(0.026 + 0.034 * b, 0.02 + 0.026 * a);
		vec2 in_ = abs(off) - half_;
		float on = step(max(in_.x, in_.y), 0.0) * step(0.34, cityNoise(off * 60.0 + cell));
		vec3 ink = b < 0.3 ? vec3(0.7, 0.69, 0.64) : b < 0.5 ? vec3(0.55, 0.06, 0.04) : b < 0.68 ? vec3(0.03, 0.12, 0.34)
			: b < 0.84 ? vec3(0.62, 0.42, 0.03) : vec3(0.02);
		float band = step(abs(off.y + 0.3 * half_.y), half_.y * 0.22) + step(length(off - vec2(-half_.x * 0.4, half_.y * 0.35)), half_.y * 0.34);
		ink = mix(ink, vec3(0.62) - ink * 0.8, clamp(band, 0.0, 1.0) * step(0.4, a));
		paint = mix(paint, ink * (0.6 + 0.4 * cityNoise(off * 90.0)), on * 0.9);
	}
	float scratch = abs(cityNoise(face * vec2(7.0, 31.0) + place_) - 0.5);
	paint = mix(paint, paint * 1.5 + 0.03, (1.0 - smoothstep(0.004, 0.012, scratch)) * step(0.62, cityNoise(face * 3.0 + place_)) * 0.6);
	return paint;
}`;

const COLOUR = /* glsl */ `
int code = int(vFace.w + 0.5);
int kind = code / 4;
int rivets = code - kind * 4;
vec2 face = vFace.xy;
float footprint = max(length(dFdx(vCity)), length(dFdy(vCity)));
float near_ = 1.0 - smoothstep(0.004, 0.016, footprint);
diffuseColor.rgb = vTint.rgb * vTint.rgb;
hackerHigh = 0.0;
hackerMetal = 0.0;
// Told from the middle of the bridge, or a hash two kilometres out runs short of digits.
vec3 here = vCity - vec3(-2012.0, 0.0, -470.0);
float broad = cityNoise(here.xz * 0.31 + here.y * 0.43);
float fine = cityNoise(vec2(here.x + here.z, here.y * 1.7) * 3.1) * 0.6 + cityNoise(vec2(here.x - here.z, here.y) * 11.0) * 0.4;
if (${is('iron')}) {
	// Coat over coat, faded by the sun, chalky in places.
	diffuseColor.rgb *= 0.86 + 0.24 * broad + 0.08 * (fine - 0.5);
	vec2 r = rivets > 0 && footprint < 0.03 ? rivetAt(face, vFace.z, rivets) * (1.0 - smoothstep(0.008, 0.03, footprint)) : vec2(0.0);
	// Where plates overlap water stays, and rust comes through and runs down.
	float edge = vFace.z > 0.0 ? smoothstep(vFace.z - 0.05, vFace.z, abs(face.y)) : 0.0;
	float bloom = cityNoise(face * vec2(1.7, 9.0) + here.xz * 0.6) * 0.55 + cityNoise(face * 23.0 + here.z) * 0.45;
	float lying = max(-vUpward.y, 0.0) * 0.12 + max(vUpward.y, 0.0) * 0.05;
	float rust = smoothstep(0.7, 0.96, bloom * 0.84 + edge * 0.26 + r.y * 0.14 + lying + (broad - 0.5) * 0.2);
	float runs = cityNoise(vec2((here.x + here.z) * 9.0, here.y * 0.5)) * (1.0 - abs(vUpward.y));
	rust = max(rust, 0.5 * smoothstep(0.7, 0.95, runs + (broad - 0.5) * 0.3));
	diffuseColor.rgb *= 1.0 - 0.34 * (r.y - r.x);
	diffuseColor.rgb *= 1.0 + 0.16 * r.x;
	vec3 brown = mix(vec3(0.135, 0.062, 0.032), vec3(0.075, 0.042, 0.029), cityNoise(face * 40.0));
	diffuseColor.rgb = mix(diffuseColor.rgb, brown, rust * 0.78);
	// Soot of a hundred years of steam lies on what looks up and in every corner.
	diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.35, 0.9, cityNoise(here.xz * 1.3 + here.y));
	hackerHigh = r.x * 7.0 + (fine - 0.5) * 0.5 - rust * 0.7;
	diffuseColor.rgb = stuck(diffuseColor.rgb, face, here, footprint);
} else if (${is('stone')}) {
	// Courses of 42 cm; every stone has its own tone and its edges are worn round.
	float course = floor(face.y / 0.42);
	float along = face.x + (mod(course, 2.0) * 0.5 + 0.2 * cityHash(vec2(course, 3.0))) * 0.9;
	vec2 cell = vec2(floor(along / 0.9), course);
	vec2 in_ = vec2(fract(along / 0.9) * 0.9, fract(face.y / 0.42) * 0.42);
	float joint = min(min(in_.x, 0.9 - in_.x), min(in_.y, 0.42 - in_.y));
	float open_ = 1.0 - smoothstep(0.004, 0.012 + footprint, joint);
	float tone = cityHash(cell + 11.0);
	diffuseColor.rgb *= 0.74 + 0.42 * tone + 0.22 * (fine - 0.5);
	diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.95, 0.84), cityHash(cell + 4.0) * 0.5);
	diffuseColor.rgb *= 1.0 - 0.5 * open_ * (1.0 - smoothstep(0.01, 0.05, footprint));
	float soot = cityNoise(vec2((here.x + here.z) * 0.9, here.y * 0.24)) * 0.6 + broad * 0.4;
	diffuseColor.rgb *= 1.0 - 0.52 * smoothstep(0.36, 0.86, soot);
	hackerHigh = smoothstep(0.0, 0.035, joint) * 7.0 + fine * 2.6 + cityNoise(face * 31.0) * 1.3;
} else if (${is('concrete')}) {
	float board = fract(face.y / 0.5);
	float seam = 1.0 - smoothstep(0.0, 0.012 + footprint, min(board, 1.0 - board) * 0.5);
	diffuseColor.rgb *= 0.78 + 0.3 * broad + 0.18 * (fine - 0.5) - 0.12 * seam * near_;
	float runs = cityNoise(vec2((here.x + here.z) * 2.3, here.y * 0.2));
	diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(0.5, 0.95, runs) * (1.0 - abs(vUpward.y));
	hackerHigh = fine * 1.4 + cityNoise(face * 37.0) * 0.9;
	if (vUpward.y > 0.9 && footprint < 0.12) {
		// Underfoot it is laid in slabs, none quite like the next, with dirt in the joints.
		vec2 slab = face / 0.5;
		vec2 in_ = abs(fract(slab) - 0.5) * 0.5;
		float gap = smoothstep(0.243 - footprint * 0.5, 0.249, max(in_.x, in_.y)) * (1.0 - smoothstep(0.03, 0.12, footprint));
		diffuseColor.rgb *= (0.9 + 0.18 * cityHash(floor(slab) + 3.0)) * (1.0 - 0.45 * gap);
		diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.62, 0.8, cityNoise(face * 1.7) * 0.6 + cityNoise(face * 9.0) * 0.4);
		hackerHigh -= 3.0 * gap;
	}
} else if (${is('asphalt', 'paving')}) {
	float grit = cityNoise(here.xz * 61.0) * 0.5 + cityNoise(here.xz * 137.0) * 0.5;
	diffuseColor.rgb *= 0.8 + 0.26 * broad + 0.34 * (grit - 0.5) * near_;
	// Old patches with a seam of tar, and the tracks of the wheels.
	vec2 patch_ = floor(vec2(face.x / 5.3, face.y / 1.9 + 7.0));
	float mended = step(0.8, cityHash(patch_));
	diffuseColor.rgb *= 1.0 - 0.16 * mended;
	vec2 rim = vec2(fract(face.x / 5.3) * 5.3, fract(face.y / 1.9 + 7.0) * 1.9);
	float seam = min(min(rim.x, 5.3 - rim.x), min(rim.y, 1.9 - rim.y));
	diffuseColor.rgb *= 1.0 - 0.45 * mended * (1.0 - smoothstep(0.01, 0.03 + footprint, seam));
	float crack = abs(cityNoise(here.xz * 0.9 + 4.0 * cityNoise(here.xz * 0.35)) - 0.5);
	diffuseColor.rgb *= 1.0 - 0.4 * (1.0 - smoothstep(0.002, 0.006 + footprint * 0.4, crack)) * near_;
	if (kind == ${KINDS.indexOf('asphalt')}) {
		float lane = abs(abs(face.y) - 1.72);
		float wheel = exp(-pow((lane - 0.76) / 0.26, 2.0));
		diffuseColor.rgb *= 1.0 + 0.1 * wheel - 0.13 * exp(-lane * lane * 9.0);
	} else {
		// Chewing gum, trodden flat and black.
		vec2 gum = here.xz / 0.55;
		vec2 off = fract(gum) - 0.25 - 0.5 * vec2(cityHash(floor(gum)), cityHash(floor(gum) + 9.0));
		diffuseColor.rgb *= 1.0 - 0.4 * near_ * (1.0 - smoothstep(0.025, 0.04, length(off))) * step(0.5, cityHash(floor(gum) + 5.0));
	}
	hackerHigh = grit * 1.6;
} else if (${is('rail')}) {
	hackerMetal = 0.92;
	diffuseColor.rgb *= 0.92 + 0.16 * fine;
} else if (${is('rust')}) {
	diffuseColor.rgb *= 0.7 + 0.6 * fine;
	hackerHigh = fine * 2.0;
} else if (${is('wood')}) {
	float grain = cityNoise(vec2(face.x * 2.0, face.y * 46.0));
	diffuseColor.rgb *= 0.66 + 0.5 * grain + 0.2 * (broad - 0.5);
	hackerHigh = grain * 2.5;
} else if (${is('plain', 'sheet')}) {
	diffuseColor.rgb *= 0.88 + 0.2 * broad + 0.1 * (fine - 0.5);
	if (kind == ${KINDS.indexOf('sheet')}) {
		float fold = abs(fract(face.x / 0.32) - 0.5);
		hackerHigh = 24.0 * smoothstep(0.12, 0.3, fold);
		diffuseColor.rgb *= 0.86 + 0.2 * smoothstep(0.1, 0.3, fold);
	}
}`;

const ROUGH = /* glsl */ `
roughnessFactor = vTint.a;
if (${is('iron')}) roughnessFactor = clamp(vTint.a + 0.3 * (fine - 0.5) + 0.12 * broad, 0.3, 1.0);
if (${is('asphalt')}) roughnessFactor = 0.86 + 0.1 * (fine - 0.5);
`;

const GLOW = /* glsl */ `
if (${is('lamp')}) totalEmissiveRadiance += vTint.rgb * vTint.rgb * (vTint.a < 0.02 ? 5.0 : uLit * 7.0 + 0.02);
`;

const RELIEF = /* glsl */ `
#include <normal_fragment_maps>
{
	// The light sees how high the face is here and beside: rivets, joints, grit.
	float up = hackerHigh * 0.001 * (1.0 - smoothstep(0.006, 0.05, footprint));
	vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
	vec3 a = cross(q1, normal), b = cross(normal, q0);
	float det = dot(q0, a);
	vec3 lean = sign(det) * (dFdx(up) * a + dFdy(up) * b);
	normal = normalize(abs(det) * normal - lean);
}`;

export type Skin = { material: MeshStandardMaterial; lit: { value: number } };

export function skin(more: { double?: boolean } = {}): Skin {
	const lit = { value: 0 };
	const material = weathered(new MeshStandardMaterial({ roughness: 0.7 }), {
		...{ soak: 0.3, film: 0.14, snow: true },
		...{ head: HEAD + STUCK, colour: COLOUR, rough: ROUGH, glow: GLOW }
	});
	if (more.double) material.side = 2;
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, gl) => {
		weather.call(material, shader, gl);
		shader.uniforms.uLit = lit;
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec4 aFace;\nattribute vec4 aTint;\nvarying vec4 vFace;\nvarying vec4 vTint;'
			)
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>\nvFace = ${FACE_GLSL};\nvTint = aTint;`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', RELIEF)
			.replace(
				'#include <metalnessmap_fragment>',
				'#include <metalnessmap_fragment>\nmetalnessFactor = hackerMetal;'
			);
	};
	const key = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `hacker ${key}`;
	return { material, lit };
}
