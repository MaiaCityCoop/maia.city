// What one walks and drives on over the river: asphalt, setts, slabs, kerbs, paint and rails, drawn
// by arithmetic, so a bridge needs no picture of its own. The colours are the ground's, so the
// street runs on without a change.
import { Color, MeshStandardMaterial, Vector4 } from 'three';
import { KINDS, type Kind } from '../ground/kinds';
import { weathered } from '../surface';

/** What a strip of a deck is paved with, and which of the ground's kinds it carries on. */
export const PAVINGS = {
	asphalt: 'road',
	setts: 'setts',
	slabs: 'walk',
	cycle: 'cycle',
	kerb: 'kerb',
	paint: 'paint',
	steel: 'steel',
	groove: 'groove',
	path: 'trail',
	gutter: 'gutter'
} as const satisfies Record<string, Kind>;
export type Paving = keyof typeof PAVINGS;
const NAMES = Object.keys(PAVINGS) as Paving[];
export const pavingOf = (name: Paving): number => NAMES.indexOf(name);
const is = (...names: Paving[]) => `(${names.map((n) => `kind == ${pavingOf(n)}`).join(' || ')})`;

const HEAD = /* glsl */ `
uniform vec4 uTones[${NAMES.length}];
varying vec4 vRun;
struct Deck { vec3 colour; float rough; float metal; vec2 slope; };
/** How much of a pattern this fine is still wider than a pixel. */
float seen(float size, float px) { return 1.0 - smoothstep(size * 0.25, size * 0.9, px); }
float under(float low, float high, float v) { return 1.0 - smoothstep(low, high, v); }
/**
 * How much of a pixel a joint fills: half its width, metres to its middle, metres from one to the
 * next, and the pixel's own size. Far off it is what all joints together darken.
 */
float joint(float half_, float off, float size, float px) {
	float sharp = clamp(0.5 + (half_ - off) / max(px, 0.0012), 0.0, 1.0);
	return mix(sharp, 2.0 * half_ / size, smoothstep(0.3, 0.9, px / size));
}
struct Stone { vec2 at; float id; vec2 joints; float shown; };
/** Stones in rows along x: where in its stone a place is, its number, and both kinds of joints. */
Stone stones(vec2 p, vec2 size, float half_, vec2 px) {
	float row = floor(p.y / size.y);
	vec2 q = vec2(p.x / size.x + 0.5 * mod(row, 2.0) + 0.2 * cityHash(vec2(row, 7.0)), p.y / size.y);
	Stone s;
	s.at = fract(q) - 0.5;
	s.id = cityHash(floor(q));
	vec2 off = (0.5 - abs(s.at)) * size;
	s.joints = vec2(joint(half_, off.x, size.x, px.x), joint(half_, off.y, size.y, px.y));
	s.shown = seen(size.x, px.x) * seen(size.y, px.y);
	return s;
}
Deck pave(int kind, vec2 run, vec3 tone, float rough, vec2 wide) {
	Deck d = Deck(tone, rough, 0.0, vec2(0.0));
	float px = max(wide.x, wide.y);
	float broad = cityNoise(run * vec2(0.23, 0.41)), patch_ = cityNoise(run * 1.7 + 31.0);
	float grain = cityNoise(run * 61.0) - 0.5, fine = cityNoise(run * 173.0) - 0.5;
	float near = seen(0.02, px), close = seen(0.007, px);
	// Wheels and soles polish their own tracks and leave the rest darker.
	float track = cityNoise(vec2(run.x * 0.02, run.y * 1.3));
	if ${is('asphalt', 'cycle', 'path')} {
		d.colour *= 0.8 + 0.18 * broad + 0.12 * patch_ + 0.16 * track;
		d.colour *= 1.0 + 0.5 * grain * near + 0.5 * fine * close;
		d.slope = vec2(cityNoise(run * 88.0 + 5.0) - 0.5, cityNoise(run * 88.0 - 9.0) - 0.5) * 0.5 * near;
		// Cracks that somebody has poured shut with tar, all of them two fingers wide.
		float vein = cityNoise(run * vec2(0.6, 0.8) + 2.0 * cityNoise(run * 0.9));
		float grow = length(vec2(dFdx(vein), dFdy(vein))) / max(px, 1e-4);
		float off = abs(vein - 0.5) / max(grow, 0.05);
		float tar = under(0.012, 0.03, off) * step(0.7, cityNoise(run * 0.13 + 17.0)) * (kind == ${pavingOf('asphalt')} ? 1.0 : 0.0);
		d.colour *= 1.0 - 0.45 * tar * seen(0.08, px);
		d.rough -= 0.25 * tar;
	} else if ${is('setts')} {
		Stone s = stones(run.yx, vec2(0.19, 0.155), 0.007, wide.yx);
		float gap = max(s.joints.x, s.joints.y);
		d.colour *= 0.82 + 0.16 * broad + 0.2 * track;
		d.colour *= mix(1.0, 0.72 + 0.56 * s.id, s.shown) * (1.0 + 0.3 * grain * near);
		d.colour = mix(d.colour, vec3(0.085, 0.078, 0.066), gap * 0.85);
		d.slope = s.at.yx * 0.55 * s.shown;
		d.rough = mix(d.rough - 0.12 * track, 0.95, gap);
	} else if ${is('slabs')} {
		Stone s = stones(run.yx, vec2(0.5, 0.35), 0.004, wide.yx);
		float gap = max(s.joints.x, s.joints.y);
		d.colour *= (0.84 + 0.22 * broad + 0.1 * patch_) * mix(1.0, 0.93 + 0.14 * s.id, s.shown);
		// A few were laid anew and are still pale.
		d.colour *= 1.0 + 0.16 * step(0.93, s.id) * s.shown + 0.24 * grain * near;
		d.colour = mix(d.colour, vec3(0.11, 0.1, 0.085), gap * 0.75);
		// Gum, trodden flat and black.
		vec2 cell = floor(run * 2.2), spot = fract(run * 2.2) - 0.5;
		vec2 to = 0.35 * (vec2(cityHash(cell), cityHash(cell + 9.0)) - 0.5);
		float gum = under(0.035, 0.05, length(spot - to)) * step(0.8, cityHash(cell + 3.0));
		d.colour *= 1.0 - 0.4 * gum * seen(0.03, px);
		d.slope = vec2(grain, fine) * 0.12 * close;
	} else if ${is('kerb', 'gutter')} {
		float along = fract(run.x);
		float gap = joint(0.005, min(along, 1.0 - along), 1.0, wide.x);
		d.colour *= (0.86 + 0.28 * cityHash(vec2(floor(run.x), 2.0))) * (1.0 + 0.5 * grain * near);
		d.colour *= 1.0 - 0.5 * gap;
	} else if ${is('paint')} {
		float gone = smoothstep(0.45, 0.85, cityNoise(run * 9.0) * 0.55 + patch_ * 0.45);
		d.colour *= 1.0 + 0.2 * grain * near;
		d.colour = mix(d.colour, uTones[${pavingOf('asphalt')}].rgb, gone * 0.6);
	} else if ${is('steel')} {
		d.metal = 0.6;
		d.rough = 0.24 + 0.2 * patch_;
		d.colour *= 0.6 + 0.5 * broad;
	} else d.colour *= 0.7;
	return d;
}`;

const COLOUR = /* glsl */ `
int kind = int(vRun.z + 0.5);
vec2 wideRun = fwidth(vRun.xy);
Deck deck = pave(kind, vRun.xy, uTones[kind].rgb, uTones[kind].a, wideRun);
diffuseColor.rgb = deck.colour;`;

const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
	vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
	vec2 s0 = dFdx(vRun.xy), s1 = dFdy(vRun.xy);
	vec3 a = cross(q1, normal), b = cross(normal, q0);
	vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
	float size = max(dot(T, T), dot(B, B));
	if (size > 0.0) normal = normalize(normal + (T * deck.slope.x + B * deck.slope.y) * inversesqrt(size) * (1.0 - 0.7 * uWet));
}`;

export function paving(): MeshStandardMaterial {
	const colour = new Color();
	const tones = NAMES.map((name) => {
		const look = KINDS.find((k) => k.name === PAVINGS[name])!;
		colour.set(look.colour);
		return new Vector4(colour.r, colour.g, colour.b, look.rough);
	});
	// A hair above the ground's own street, which goes on underneath where a bridge crosses land.
	const plain = new MeshStandardMaterial({
		roughness: 1,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -4
	});
	const material = weathered(plain, {
		soak: 0.42,
		film: 0.1,
		head: HEAD,
		colour: COLOUR,
		rough: 'roughnessFactor = deck.rough; metalnessFactor_ = deck.metal;',
		// Pools of light under the lamps; how much each corner gets is worked out when it is built.
		glow: `totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.44) * vRun.w * uNight * 4.0;`
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, gl) => {
		weather.call(material, shader, gl);
		shader.uniforms.uTones = { value: tones };
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec4 aRun;\nvarying vec4 vRun;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = aRun;');
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <color_fragment>',
				'#include <color_fragment>\nfloat metalnessFactor_ = 0.0;'
			)
			.replace(
				'#include <metalnessmap_fragment>',
				'#include <metalnessmap_fragment>\nmetalnessFactor = metalnessFactor_;'
			)
			.replace('#include <normal_fragment_maps>', NORMAL);
	};
	return material;
}
