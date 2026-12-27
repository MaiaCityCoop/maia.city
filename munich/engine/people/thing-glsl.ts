// How a thing's row in the table becomes a place in the city and a surface that is lit, wet,
// painted with posters or switched on at night.
import { BURNS, ROUND } from '../yards/life/light';
import { CHUNK_HEAD } from './chunks';
import { SCENES } from './crowd';
import { READ_LIBRARY } from './library';
import { CODE } from './models/stuff';
import { ALONE, AMBER, CLEAR, CROSS, CYCLE, MAIN, SIDE } from './signals';

export const PER_THING = 3;
export const THING_ROW = 256;
export const LAMP_COLOUR = 'vec3(1.0, 0.64, 0.33)';

/** The same plan as `aspectAt` and `walks` in signals.ts, for one lens: 1 while it is lit. */
const LENS = /* glsl */ `
float lensLit(int code, float plan, float time) {
	bool alone = plan >= 2000.0;
	plan = mod(plan, 2000.0);
	bool side = plan >= 1000.0;
	float t = mod(time + mod(plan, 1000.0), ${CYCLE}.0);
	float start = side ? ${(MAIN + AMBER + CLEAR).toFixed(1)} : 0.0;
	float green = side ? ${SIDE}.0 : alone ? ${MAIN + ALONE}.0 : ${MAIN}.0;
	bool go = t >= start && t < start + green;
	bool amber = t >= start + green && t < start + green + ${AMBER}.0;
	bool ready = !go && mod(start - t, ${CYCLE}.0) <= 1.0;
	if (code == ${CODE.green}) return go ? 1.0 : 0.0;
	if (code == ${CODE.amber}) return amber || ready ? 1.0 : 0.0;
	if (code == ${CODE.red}) return !go && !amber ? 1.0 : 0.0;
	float free = side ? 0.0 : ${MAIN + AMBER}.0 + (alone ? ${ALONE}.0 : 0.0);
	float last = side ? ${(MAIN + AMBER + CLEAR).toFixed(1)} : ${CYCLE}.0;
	bool walk = t > free + 1.0 && t < last - ${CROSS}.0;
	return (code == ${CODE.walk}) == walk ? 1.0 : 0.0;
}`;

/** The same sum as `burnsAt` in yards/life/light.ts; dark while its people are at home for long. */
const STAIR = /* glsl */ `
uniform float uCrowd[${SCENES.length}];
float stairLit(float plan, float rank, float time) {
	if (plan < 1.0 || rank >= uCrowd[${SCENES.indexOf('yard')}]) return 0.0;
	float every = floor(plan / ${ROUND}.0);
	return step(mod(time - mod(plan, ${ROUND}.0), every), ${BURNS}.0);
}`;

const SHARED = /* glsl */ `
varying vec3 vOwn;
varying vec3 vTint;
varying vec3 vTrim;
varying vec4 vStuff;
varying vec3 vRestAt;
varying float vSeed;
flat varying int vCode;
`;

export const THING_HEAD = /* glsl */ `
${CHUNK_HEAD}
${READ_LIBRARY}
uniform highp sampler2D uThings;
vec4 rowOf(int thing, int n) {
	return texelFetch(uThings, ivec2((thing % ${THING_ROW}) * ${PER_THING} + n, thing / ${THING_ROW}), 0);
}
vec3 unpackColour(float packedColour) {
	int c = int(packedColour);
	return pow(vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0, vec3(2.2));
}
${LENS}
${STAIR}
${SHARED}`;

export const THING_BODY = /* glsl */ `
	vec4 a, b;
	readCorner(cornerNow(), a, b);
	int id = int(aWhat.x);
	vec4 at = rowOf(id, 0), more = rowOf(id, 1);
	vec3 rest = vec3(a.x * more.x, a.yz);
	vec3 n = unpackNormal(a.w);
	float c = cos(at.w), s = sin(at.w);
	placeNow = at.xyz + vec3(c * rest.x - s * rest.z, rest.y, s * rest.x + c * rest.z);
	normalNow = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
	int codes = int(b.y);
	vCode = codes % 32;
	float lit = vCode >= ${CODE.red} && vCode <= ${CODE.walk} ? lensLit(vCode, more.w, uTime) : more.w;
	if (vCode == ${CODE.stair}) lit = stairLit(more.z, more.w, uTime);
	vStuff = vec4(float(codes / 32) / 31.0, b.z, lit, b.w);
	vTint = unpackColour(more.y);
	vTrim = unpackColour(more.z);
	vOwn = unpackColour(b.x);
	vRestAt = a.xyz;
	vSeed = rowOf(id, 2).x;
`;

export const THING_SKIN = /* glsl */ `
${SHARED}
vec3 brightOf(float t) {
	vec3 pure = clamp(abs(fract(t + vec3(0.0, 0.67, 0.33)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
	// Printer's ink on paper is never as loud as a screen.
	return mix(vec3(dot(pure, vec3(0.3, 0.6, 0.1))), pure, 0.42 + 0.25 * fract(t * 7.0)) * 0.8;
}
/** A sheet of a poster: a ground, a block of colour, a few lines that stand for words. */
vec3 poster(vec2 p, float seed) {
	vec2 sheet = floor(p), within = fract(p);
	float h = cityHash(sheet + seed * 91.0);
	vec3 paper = mix(vec3(0.75, 0.72, 0.64), brightOf(h) * 0.55 + 0.1, step(0.45, h));
	float block = step(0.12, within.x) * step(within.x, 0.88) * step(0.36, within.y) * step(within.y, 0.9);
	float words = step(0.14, within.x) * step(within.x, 0.5 + 0.35 * cityHash(vec2(floor(within.y * 16.0), h)))
		* step(0.08, within.y) * step(within.y, 0.3) * step(0.45, fract(within.y * 16.0));
	float disc = step(length((within - vec2(0.5, 0.63)) * vec2(1.0, 1.4)), 0.12 + 0.16 * fract(h * 9.0));
	vec3 c = mix(paper, brightOf(h * 3.7) * 0.5, block);
	c = mix(c, brightOf(h * 7.3) * 0.7 + 0.1, block * disc);
	c = mix(c, vec3(0.05), words);
	vec2 edge = min(within, 1.0 - within);
	return c * (0.6 + 0.4 * smoothstep(0.0, 0.03, min(edge.x, edge.y)));
}
/** Crates of apples, oranges, lettuce, lemons, aubergines, bread and garlic. */
vec3 goods(vec3 r, float seed) {
	vec2 crate = vec2(floor((r.x + 1.1) * 2.2727), step(r.y, 0.8));
	float kind = cityHash(crate + seed * 57.0);
	vec2 grid = r.xz * mix(16.0, 30.0, fract(kind * 5.0));
	float lump = length(fract(grid + 0.5 * floor(grid.yx)) - 0.5);
	vec3 fruit = kind < 0.16 ? vec3(0.62, 0.05, 0.03) : kind < 0.32 ? vec3(0.8, 0.3, 0.03)
		: kind < 0.5 ? vec3(0.16, 0.34, 0.05) : kind < 0.62 ? vec3(0.75, 0.6, 0.08)
		: kind < 0.72 ? vec3(0.2, 0.05, 0.14) : kind < 0.86 ? vec3(0.5, 0.3, 0.12) : vec3(0.75, 0.72, 0.6);
	return fruit * (1.25 - 1.5 * lump * lump) * (0.8 + 0.4 * cityHash(floor(grid)));
}
float thingGlow = 0.0;
`;

export const THING_COLOUR = /* glsl */ `
	vec3 own = vOwn;
	if (vCode == ${CODE.tint}) own *= vTint;
	else if (vCode == ${CODE.trim}) own *= vTrim;
	else if (vCode == ${CODE.wood}) {
		float grain = cityNoise(vec2(vRestAt.x * 3.0 + vSeed * 40.0, (vRestAt.y + vRestAt.z) * 90.0));
		own *= 0.62 + 0.5 * grain + 0.25 * (vSeed - 0.5);
	} else if (vCode == ${CODE.striped}) {
		own *= mix(vTint, vTrim, step(0.5, fract(vRestAt.x * 1.6667 + 0.25)));
	} else if (vCode == ${CODE.goods}) own = goods(vRestAt, vSeed);
	else if (vCode == ${CODE.poster}) {
		bool column = length(vRestAt.xz) > 0.45 && abs(abs(vRestAt.z) - 0.06) > 0.02;
		own = column
			? poster(vec2(atan(vRestAt.x, vRestAt.z) * 0.7639, (vRestAt.y - 0.48) / 1.31), vSeed)
			: poster(vec2((vRestAt.x + 0.34) / 0.68, (vRestAt.y - 0.7) / 1.1), vSeed);
	}
	if (vCode >= ${CODE.red} && vCode <= ${CODE.walk}) {
		thingGlow = vStuff.z;
		own = mix(vOwn * 0.06, vOwn, thingGlow);
	} else if (vCode == ${CODE.lamp}) {
		// They do not all come on at the same moment.
		thingGlow = smoothstep(0.15 + vStuff.z * 0.4, 0.3 + vStuff.z * 0.4, uNight);
	} else if (vCode == ${CODE.stair}) thingGlow = vStuff.z * smoothstep(0.02, 0.2, uNight);
	else if (vCode == ${CODE.sign}) thingGlow = uNight;
	diffuseColor.rgb = own * vStuff.w;
	diffuseColor.a = vCode == ${CODE.glass} ? 0.3 : 1.0;
`;
export const THING_ROUGH = 'roughnessFactor = 1.0 - vStuff.x * 0.92;';
export const THING_GLOW = /* glsl */ `
	metalnessFactor = vStuff.y;
	if (vCode == ${CODE.lamp}) totalEmissiveRadiance += ${LAMP_COLOUR} * thingGlow * 5.0;
	else if (vCode == ${CODE.stair}) totalEmissiveRadiance += vec3(1.0, 0.74, 0.44) * thingGlow * 0.9;
	else if (vCode == ${CODE.sign}) totalEmissiveRadiance += diffuseColor.rgb * thingGlow * 0.55;
	else if (vCode >= ${CODE.red} && vCode <= ${CODE.walk})
		totalEmissiveRadiance += vOwn * thingGlow * mix(2.6, 1.1, uNight);
`;
