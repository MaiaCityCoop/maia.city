// The shader's tools: steady random numbers, joints that stay calm from afar, water that moves.
import { CORE } from '../../../city/geo';
import { FIELD, type Kind, kindOf, LANE_STEPS, LAYERS } from '../kinds';
import { WEAR_TILE } from '../pictures';

/**
 * The slabs of the shopping streets: their courses and middle length, after how many turns of the
 * three courses one is dark, how far from the walls the channel of small setts runs; and both
 * sides of a pavement's slab.
 */
export const SLAB = {
	courses: [0.42, 0.4, 0.4],
	long: 0.58,
	band: 4,
	channel: 3.5,
	pavement: [0.4, 0.6]
} as const;
export const SLAB_GLSL = {
	square: `vec3(${SLAB.courses.join(', ')}), ${SLAB.long}`,
	pavement: `vec3(${SLAB.pavement[0]}), ${SLAB.pavement[1]}`
};

const is = (...kinds: Kind[]) => `(${kinds.map((k) => `kind == ${kindOf(k)}`).join(' || ')})`;

const span = (FIELD.size * FIELD.step).toFixed(1);

export const TOOLS = /* glsl */ `
varying vec4 vPaved;
varying vec4 vTone;
varying vec3 vPicture;
uniform highp sampler2DArray uPaving;
uniform sampler2D uField;

#define IS_TAR ${is('road', 'trambed', 'paint', 'redlane', 'cycle', 'symbol', 'yard', 'trail')}
#define IS_PAINT ${is('paint', 'symbol')}
#define IS_DRIVEN ${is('road', 'lane', 'trambed', 'paint', 'redlane', 'gutter', 'steel', 'groove')}
#define IS_SLAB ${is('slabs')}
#define IS_PLATE ${is('pavement', 'walk', 'plates', 'platform', 'trackpad')}
#define IS_STONE ${is('kerb', 'rim')}
#define IS_RIBBED ${is('tactile')}
#define IS_SETT ${is('setts', 'lane', 'gutter', 'bank')}
#define IS_STEEL ${is('steel', 'steelflush')}
#define IS_GROOVE ${is('groove', 'grooveflush')}
#define IS_GREEN ${is('grass', 'tramgrass')}
#define IS_LOOSE ${is('gravel', 'sand', 'wood', 'rail')}
#define IS_WATER ${is('river', 'pond', 'basin', 'pool', 'foam')}
#define IS_RIVER ${is('river', 'foam')}
#define IS_FOAM ${is('foam')}
#define IS_BASIN ${is('basin', 'pool')}
#define WEAR ${LAYERS.indexOf('wear')}.0

float grain(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float swell(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x),
		mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y);
}
/** Noise with its slope: the height in x, the slope in yz. */
vec3 wave(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
	float a = grain(i), b = grain(i + vec2(1, 0)), c = grain(i + vec2(0, 1)), d = grain(i + vec2(1, 1));
	return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
		du * (vec2(b, c) - a + (a - b - c + d) * u.yx));
}
/** How much of a pixel a joint covers: \`off\` from its middle, \`wide\`, in a pixel \`px\` across. */
float joint(float off, float wide, float px) {
	return clamp((wide * 0.5 - abs(off)) / max(px, 1e-4) + 0.5, 0.0, 1.0) * min(1.0, wide / max(px, 1e-4));
}
struct Slab { float joint; float own; float row; vec2 lean; };
/** Slabs in courses of three widths, each slab with its own length; uv in metres. */
Slab slabs(vec2 uv, vec2 px, vec3 courses, float size, float gap) {
	float all = courses.x + courses.y + courses.z;
	float turns = floor(uv.y / all);
	float v = uv.y - turns * all;
	float row = turns * 3.0, tall = courses.x;
	if (v > courses.x + courses.y) { v -= courses.x + courses.y; row += 2.0; tall = courses.z; }
	else if (v > courses.x) { v -= courses.x; row += 1.0; tall = courses.y; }
	float u = uv.x / size + grain(vec2(row, 7.0)) * 5.0;
	float col = floor(u);
	// The joint between two slabs moves a little, so no two are the same length.
	float at = 0.18 * (grain(vec2(col, row)) - 0.5);
	float next = 1.0 + 0.18 * (grain(vec2(col + 1.0, row)) - 0.5);
	u -= col;
	if (u < at) { next = at; col -= 1.0; at = -1.0; } else if (u > next) { at = next; col += 1.0; next = 2.0; }
	float du = min(u - at, next - u) * size;
	float dv = min(v, tall - v);
	Slab s;
	s.own = grain(vec2(col * 1.7, row * 3.1));
	s.row = row;
	float calm = smoothstep(0.7, 0.2, max(px.x / size, px.y / tall));
	s.joint = mix(gap / size + gap / tall, max(joint(du, gap, px.x), joint(dv, gap, px.y)), calm);
	s.own = mix(0.5, s.own, calm);
	s.lean = (vec2(s.own, fract(s.own * 17.3)) - 0.5) * calm;
	return s;
}
/** Rings where drops fall into water: the slope they give it. */
vec2 rings(vec2 at) {
	vec2 slope = vec2(0);
	for (int i = 0; i < 2; i++) {
		vec2 p = at * (i == 0 ? 3.1 : 4.7) + float(i) * 11.3;
		vec2 id = floor(p);
		float beat = uTime * (1.3 + 0.7 * grain(id + 3.0)) + grain(id) * 7.0;
		float age = fract(beat);
		vec2 drop = 0.25 + 0.5 * vec2(grain(id + floor(beat)), grain(id.yx + floor(beat) + 5.0));
		vec2 to = fract(p) - drop;
		float d = length(to), front = d - age * 0.5;
		slope += to / max(d, 0.01) * sin(front * 48.0) * exp(-abs(front) * 20.0) * (1.0 - age);
	}
	return slope;
}
/** One picture of the array; \`mixed\` breaks up its repeat with a second, turned copy. */
vec4 picture(vec2 uv, float layer, bool mixed) {
	vec2 dx = dFdx(uv), dy = dFdy(uv);
	vec4 a = texture(uPaving, vec3(uv, layer));
	if (!mixed) return a;
	mat2 turn = mat2(0.62, 0.785, -0.785, 0.62) * 0.83;
	vec4 b = textureGrad(uPaving, vec3(turn * uv + 0.37, layer), turn * dx, turn * dy);
	b.rg = (mat2(0.62, -0.785, 0.785, 0.62) * (b.rg - 0.5)) + 0.5;
	return mix(a, b, smoothstep(0.35, 0.65, swell(uv * 1.9)));
}
vec4 wearAt(vec2 at) { return texture(uPaving, vec3(at / ${WEAR_TILE.toFixed(1)}, WEAR)); }
vec4 fieldAt(vec2 at) {
	return texture2D(uField, (at - vec2(${CORE.minX.toFixed(1)}, ${CORE.minZ.toFixed(1)})) / ${span});
}
/** Where on its lane a point lies: 0 is the lane's middle, 0.5 the line between two lanes. */
float laneAt(float told, float px) {
	float lane = (told * 255.0 - 128.0) / ${LANE_STEPS}.0;
	// Where the lanes of two streets meet, the map runs through many lanes within a few metres.
	// No wheel ever drove there: that is a line between lanes, not a fan of ruts.
	float hurry = length(vec2(dFdx(lane), dFdy(lane))) / max(px, 0.001);
	return mix(abs(fract(lane + 0.5) - 0.5), 0.5, smoothstep(0.42, 0.62, hurry));
}
`;
