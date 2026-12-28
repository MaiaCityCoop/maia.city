// Which way every strand runs is asked of the comb (measured/hair-comb.ts) at each point, so strands
// run on from one closed skin of hair to the next without a seam. Their broad relief is worked out
// with its slope, not guessed from pixel to pixel, and fades before it is finer than the picture:
// nothing in it can glint on its own.
import { ALL_SHEETS, BALL, COIL, COMBS, KNOTS, PART_END, ROUND } from '../measured/hair-comb';
import { HEART } from '../measured/hair-scalp';

const n = (v: number) => v.toFixed(5);
const TURN = 2 * Math.PI * ROUND;
const first = COMBS.findIndex((c) => c.parted);
const rows = (of: (c: (typeof COMBS)[number]) => readonly number[]) =>
	COMBS.map((c) => `vec4(${of(c).map(n).join(', ')})`).join(', ');
const middles = KNOTS.map((k) => `vec3(0.0, ${n(k.y)}, ${n(k.z)})`);

export const COMB = /* glsl */ `
/** Every comb: a point of its axis or parting and how it leans; its winding, and which way it runs. */
const vec4 COMB_AT[${COMBS.length}] = vec4[${COMBS.length}](${rows((c) => [c.x, c.y, c.z, c.up])});
const vec3 COMB_ON[${COMBS.length}] = vec3[${COMBS.length}](${rows((c) => [c.back, c.swirl, c.to]).replaceAll('vec4', 'vec3')});
/** Of every sheet: turns to its first column, and turns from one column to the next. */
const vec2 SHEET_AT[${ALL_SHEETS.length}] = vec2[${ALL_SHEETS.length}](${ALL_SHEETS.map((s) => `vec2(${n(-s.reach)}, ${n((2 * s.reach) / s.columns)})`).join(', ')});
/** Turns across the strands and metres along them. The same as strandAt() in measured/hair-comb.ts. */
vec2 strandAt(vec3 at, int comb) {
	vec3 heart = vec3(${HEART.map(n).join(', ')}), r = heart + normalize(at - heart) * ${n(BALL)};
	vec4 c = COMB_AT[comb];
	vec3 d = COMB_ON[comb];
	float x = r.x - c.x, y = r.y - c.y, z = r.z - c.z;
	if (comb >= ${first}) {
		float side = x < 0.0 ? -1.0 : 1.0, drop = max(-y, 0.0);
		float ahead = 1.0 - smoothstep(-0.08, -0.02, r.z);
		float far = z > 0.0 ? length(vec2(x, z)) : abs(x);
		float lean = z > 0.0 ? x / max(far, 0.00001) : side;
		float base = z > 0.0 ? atan(x, z) * ${n(ROUND)} : side * (${n((Math.PI / 2) * ROUND)} - z + 0.6 * drop * ahead);
		return vec2((base + lean * (c.w * min(far, 0.07) + d.x * drop)) / ${n(TURN)}, far + drop);
	}
	float high = y * d.x - z * c.w, on = y * c.w + z * d.x;
	float round_ = length(vec2(x, high));
	float turn = atan(x, high) / 6.2831853 + d.y * exp(-(round_ / 0.03) * (round_ / 0.03));
	return vec2(turn, 0.1 * atan(round_, -d.z * on));
}
/** Hair that is wound up: turns that go on from one round to the next, metres along them, and how
 * near the furrow between two rounds is, 0 to 1. */
vec3 coilAt(vec3 r, int which) {
	vec3 c = r - (which == 0 ? ${middles.join(' : ')});
	float round_ = atan(c.x, c.y), coil = atan(length(c.xy), c.z) / ${n(COIL)} - round_ / 6.2831853;
	float off = coil - floor(coil + 0.5);
	return vec3(coil * 0.05 + 0.3, 0.02 * round_ + 0.03 * floor(coil), exp(-(off / 0.13) * (off / 0.13)));
}
/** One layer of strands, \`many\` round the head: how high it stands, -0.5 to 0.5, and its slope. */
vec2 combs(vec2 at, float many, float lean) {
	float x = at.x * many, fade = 1.0 - smoothstep(0.3, 0.9, lean * many);
	if (fade <= 0.0) return vec2(0.0);
	vec2 i = vec2(floor(x), floor(at.y)), f = vec2(fract(x), fract(at.y));
	vec2 u = f * f * (3.0 - 2.0 * f);
	float a = mod(i.x, many), b = mod(i.x + 1.0, many);
	float low = mix(cityHash(vec2(a, i.y)), cityHash(vec2(a, i.y + 1.0)), u.y);
	float high = mix(cityHash(vec2(b, i.y)), cityHash(vec2(b, i.y + 1.0)), u.y);
	return vec2(mix(low, high, u.x) - 0.5, (high - low) * 6.0 * f.x * (1.0 - f.x) * many) * fade;
}
/** A way that is told as on the head at rest, turned as the head is turned in the picture. */
vec3 asSeen(vec3 way, vec3 flat_) {
	vec3 a = dFdx(-vViewPosition), p = dFdx(vRest), q = dFdy(vRest), e1 = p / max(length(p), 1e-20), e3 = cross(p, q);
	e3 /= max(length(e3), 1e-20);
	vec3 E1 = a / max(length(a), 1e-20);
	return dot(way, e1) * E1 + dot(way, cross(e3, e1)) * cross(flat_, E1) + dot(way, e3) * flat_;
}
/** Which way strands run here, from root to tip: where the comb stays the same within this face. */
vec3 strandOver(vec3 n, bool onHead) {
	vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), flat_ = cross(a, b);
	flat_ /= max(length(flat_), 1e-20);
	vec3 run = cross(flat_, acrossLean.x * cross(b, flat_) + acrossLean.y * cross(flat_, a));
	run /= max(length(run), 1e-20);
	if (!onHead) return run - n * dot(n, run);
	// The comb is the same from the middle of the head outward: with that way out strands bow over
	// the faces instead of breaking at their edges.
	return cross(n, cross(run, asSeen(normalize(vRest - vec3(${HEART.map(n).join(', ')})), flat_)));
}
/** And in a sheet that hangs from its parting: the told way of its corners says nothing on the crown. */
vec3 strandDown(vec3 n, vec3 told_, float side) {
	float up = smoothstep(0.35, 0.7, dot(n, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
	if (up <= 0.0) return told_;
	vec3 flat_ = cross(dFdx(-vViewPosition), dFdy(-vViewPosition)), back = vec3(vRest.x, 0.0, vRest.z - ${n(PART_END)});
	vec3 run = asSeen(back.z > 0.0 ? back / max(length(back), 1e-4) : vec3(side, 0.0, 0.0), flat_ / max(length(flat_), 1e-20));
	run -= n * dot(n, run);
	return mix(told_, run / max(length(run), 1e-4), up);
}
`;
