// What grows on a spot of green: how high, how dense, how dry, which colour. One function in GLSL,
// asked by every blade at its root and by every point of the ground, so near and far agree.
import { Vector3, Vector4 } from 'three';
import type { Air } from '../part';
import { APART_GLSL } from './apart';
import { KINDS } from './contract';
import { frostOf, YEAR } from './seasons';

export const year = {
	uLeaf: { value: new Vector3() },
	uThrough: { value: new Vector3() },
	uPoor: { value: new Vector3() },
	uStraw: { value: new Vector3() },
	/** Dryness, times the height, share laid flat, fallen leaves. */
	uYear: { value: new Vector4() },
	/** Flowers on a square metre at their best places: daisy, dandelion, clock, clover. */
	uBloom: { value: new Vector4() },
	uSown: { value: 0 },
	uFrost: { value: 0 }
};

export function turn(air: Air): void {
	const y = YEAR[air.season];
	year.uLeaf.value.set(...y.leaf);
	year.uThrough.value.set(...y.through);
	year.uPoor.value.set(...y.poor);
	year.uStraw.value.set(...y.straw);
	year.uYear.value.set(y.dry, y.tall, y.laid, y.fallen);
	year.uBloom.value.set(y.daisy, y.dandelion, y.clock, y.clover);
	year.uSown.value = y.sown;
	year.uFrost.value = frostOf(air);
}

const { lawn, meadow, flowers, bank } = KINDS;
const of = (word: 'tall' | 'uneven' | 'wide' | 'stalks' | 'litter') =>
	`${lawn[word].toFixed(4)} * lawn
		+ dot(vec3(${[meadow, flowers, bank].map((k) => k[word].toFixed(4)).join(', ')}), g.kind)`;

export const SWARD_GLSL = /* glsl */ `
uniform vec3 uLeaf, uThrough, uPoor, uStraw;
uniform vec4 uYear, uBloom;
uniform float uFrost, uSown;
struct Sward {
	vec3 leaf, through, straw;
	/** Height of the leaves in metres, and share of the ground they stand on. */
	float tall, cover;
	/** Share of dead leaves, of clover, of a tussock; 1 to -1 across the lines of a mower. */
	float dead, clover, tuft, line;
	float wide, stalks, litter;
};
#ifndef PATCH
	#define PATCH(at) texture2D(uPatches, at)
#endif
${APART_GLSL}
Sward swardAt(vec2 p, Green g) {
	Sward s;
	vec4 broad = PATCH(p / 173.0);
	vec4 mid = PATCH(mat2(0.8, 0.6, -0.6, 0.8) * p / 31.0);
	vec4 small = PATCH(mat2(0.6, -0.8, 0.8, 0.6) * p / 7.9);
	float lawn = clamp(1.0 - g.kind.x - g.kind.y - g.kind.z, 0.0, 1.0);
	s.wide = ${of('wide')};
	s.stalks = ${of('stalks')};
	s.litter = ${of('litter')};
	float uneven = ${of('uneven')};
	s.tall = ${of('tall')};
	// Dark, high tufts stand where a dog or a goose has been, tussocks where nobody mows.
	// By the water geese dig for roots: small bare hollows, ragged, one here, one there.
	float dug = PATCH(p / 43.0).a + 0.5 * (PATCH(p / 2.9).r - 0.5);
	g.wear = max(g.wear, 0.8 * lawn * smoothstep(0.2, 0.6, g.damp) * smoothstep(0.62, 0.9, dug));
	s.tuft = small.a * mix(0.55, 1.0, max(g.kind.z, g.kind.x)) * (1.0 - g.wear);
	float lumps = mid.g * 0.6 + small.r * 0.4;
	// Grass grows in bunches a hand wide, each a little higher or lower than the next.
	vec4 hand = patchApart(mat2(0.96, 0.28, -0.28, 0.96) * p, 1.9);
	s.tall *= uYear.y * (1.0 + uneven * (lumps - 0.5) * 1.5 + uneven * s.tuft * 1.4) * (1.0 + 0.35 * g.damp)
		* (0.62 + 0.76 * hand.g);
	s.tall *= mix(1.0, 0.3, smoothstep(0.08, 0.55, g.wear));
	// Dry on the humps, green in the hollows and by the water, yellow beside every path.
	float dry = uYear.x + (broad.r - 0.5) * 0.42 + (mid.g - 0.5) * 0.4 + (small.g - 0.5) * 0.26
		- 0.35 * g.damp - 0.12 * g.shade - 0.45 * s.tuft + 0.5 * smoothstep(0.1, 0.7, g.wear);
	float poor = smoothstep(0.12, 0.95, dry);
	// Clover is a finer, bluer green and stays low; it spreads in rounds.
	float round_ = PATCH(mat2(-0.6, 0.8, -0.8, -0.6) * p / 19.0).g;
	s.clover = smoothstep(0.76, 0.9, round_ + 0.12 * (small.b - 0.5)) * (1.0 - g.kind.z)
		* (1.0 - smoothstep(0.35, 0.7, g.wear)) * step(0.01, uYear.y - 0.6);
	s.leaf = mix(uLeaf, uPoor, poor);
	s.through = uThrough * mix(vec3(1.0), vec3(1.25, 0.95, 1.6), poor);
	// Trodden leaves lie on each other, and nothing shines through them any more.
	s.through *= 1.0 - 0.6 * smoothstep(0.1, 0.5, g.wear);
	// Some of the ground is another grass altogether: rye beside bent beside fescue.
	float other = mid.r;
	s.leaf *= mix(vec3(0.84, 0.9, 1.0), vec3(1.14, 1.08, 0.94), other);
	s.leaf *= mix(vec3(1.0), vec3(0.72, 0.84, 0.8), max(s.tuft, 0.6 * g.damp));
	s.leaf *= mix(vec3(0.84, 0.86, 0.9), vec3(1.16, 1.14, 1.05), hand.r);
	s.leaf = mix(s.leaf, uLeaf * vec3(0.84, 0.92, 0.95), s.clover * 0.75);
	s.through = mix(s.through, uThrough * vec3(0.85, 0.92, 1.1), s.clover * 0.75);
	s.leaf = mix(s.leaf, uLeaf * vec3(0.9, 0.96, 0.9), g.shade * 0.5);
	s.straw = uStraw * mix(0.8, 1.15, other);
	s.dead = clamp(uYear.z * 0.5 + poor * 0.42 * (0.4 + 0.6 * small.g + 0.6 * hand.r) - 0.2 * s.tuft
		- 0.3 * s.clover, 0.03, 0.85);
	s.tall *= mix(1.0, 0.62, s.clover * (1.0 - g.kind.y));
	s.line = 0.0;
	if (g.mow > 0.0) {
		float way = (g.mow * 255.0 - 1.0) / 254.0 * 3.14159265;
		s.line = sin(dot(p, vec2(-sin(way), cos(way))) * 3.14159265 / 2.6);
		s.line = clamp(s.line * 5.0, -1.0, 1.0);
	}
	// Grass gives way in tufts, not evenly: first where it stood thin.
	float hold = hand.g * 0.4 + small.b * 0.2 + small.r * 0.25 + mid.b * 0.15;
	s.cover = 1.0 - smoothstep(-0.13, 0.13, g.wear - 0.32 - 0.5 * hold);
	s.cover *= 1.0 - 0.55 * smoothstep(0.35, 0.95, g.shade + 0.35 * (hold - 0.5));
	// The border is no line: it frays by a hand's breadth.
	s.cover *= smoothstep(-0.03, 0.16, g.edge + (hold - 0.5) * 0.22);
	return s;
}
/** Flowers and leaves on a square metre: daisy, dandelion, its clock, clover; then clover's own
 * leaves, sown flowers, fallen leaves, feathers of the geese that graze by the water. */
void bloomAt(vec2 p, Green g, Sward s, out vec4 wild, out vec4 others) {
	float open_ = (1.0 - smoothstep(0.35, 0.8, g.shade)) * (1.0 - smoothstep(0.3, 0.6, g.wear))
		* smoothstep(0.02, 0.2, g.edge) * (1.0 - g.kind.y) * (1.0 - 0.8 * g.kind.z);
	vec4 a = PATCH(mat2(0.28, 0.96, -0.96, 0.28) * p / 27.0);
	vec4 b = PATCH(mat2(-0.8, 0.6, -0.6, -0.8) * p / 43.0);
	// Daisies keep to short grass in rounds a few metres wide; dandelions stand alone.
	wild.x = uBloom.x * smoothstep(0.45, 0.95, a.g) * (0.25 + 0.75 * smoothstep(0.3, 0.7, a.b));
	wild.yz = uBloom.yz * (0.12 + 0.88 * smoothstep(0.4, 0.9, b.g));
	wild.w = uBloom.w * s.clover;
	wild *= open_;
	others.x = 190.0 * s.clover * open_;
	others.y = uSown * g.kind.y * (0.3 + 0.9 * a.r) * smoothstep(0.02, 0.2, g.edge);
	others.z = uYear.w * 300.0 * (0.03 + 2.3 * g.shade + 0.08 * smoothstep(0.6, 1.0, b.r));
	others.w = 5.0 * g.damp * open_ * (1.0 - g.kind.z) * smoothstep(0.3, 0.8, a.r);
}
/** Snow lies as deep as this many metres; from a hand's breadth on, no lawn shows any more. Thin snow
 * stays in broad places and frays into single blades, and has no size of patch that comes back. */
float snowDeep(vec2 p) {
	float gone = PATCH(p / 47.0).g * 0.32 + PATCH(mat2(0.8, 0.6, -0.6, 0.8) * p / 11.0).g * 0.3
		+ PATCH(mat2(0.6, -0.8, 0.8, 0.6) * p / 2.7).g * 0.22 + PATCH(p / 0.61).b * 0.16;
	return max(uSnow * 0.17 - 0.012 - 0.055 * gone * (1.0 - uSnow), 0.0);
}
`;
