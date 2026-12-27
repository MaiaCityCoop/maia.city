// How a shader reads the baked water: the two pictures of tiles, and for whoever only knows a
// place in the city, which tile lies there.
import { TILE } from '../file';
import { SWELLS } from '../tide';
import { ACROSS, FAST, PAD } from '../sheet';

const f = (v: number) => v.toFixed(4);

export const ATLAS_GLSL = /* glsl */ `
uniform sampler2D tFlow, tBed;
/** West, north, tiles across and down of the frame. */
uniform vec4 uFrame;
uniform vec2 uAtlas;
uniform float uRise, uBrown, uIce, uLeaves, uRain;
uniform vec2 uBreeze;
uniform vec4 uLake[${SWELLS.lake}], uRiver[${SWELLS.river}];

/** Where a place of a tile, 0 to ${TILE} metres each way, lies in the pictures. */
vec2 atlasAt(float slot, vec2 local) {
	return (vec2(mod(slot, ${f(ACROSS)}), floor(slot / ${f(ACROSS)})) * ${f(PAD)} + 1.0 + local) / uAtlas;
}
/** Level over the tile's own, bed over the level, metres from the outline, share of the Isar. */
vec4 bedAt(float slot, vec2 local) { return textureLod(tBed, atlasAt(slot, local), 0.0); }
/** Metres a second east and south, roughness, stone. */
vec4 flowAt(float slot, vec2 local) {
	vec4 v = textureLod(tFlow, atlasAt(slot, local), 0.0);
	return vec4((v.xy * 255.0 - 128.0) / 127.0 * ${f(FAST)}, v.zw);
}

float lumpy(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec4 v = fract(sin(vec4(0.0, 127.1, 311.7, 438.8) + dot(i, vec2(127.1, 311.7))) * 43758.5453);
	return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y) - 0.5;
}
/** Metres a stream has washed out of the foot of its bank, or left there: too fine for the bake. */
float gnawed(vec2 at, float bed, float edge, float swing) {
	float where = smoothstep(0.75, 0.15, abs(bed + 0.05)) * smoothstep(0.0, 0.5, edge) * smoothstep(0.05, 0.15, swing);
	if (where <= 0.0) return 0.0;
	return where * mix(0.62, 0.16, smoothstep(0.3, 0.8, swing)) * (0.6 * lumpy(at * 0.83) + 0.4 * lumpy(at * 2.3));
}

/** Where the river breaks white. The bake knows it by the metre and across the whole river at once;
 * no fall of water is that straight. */
float brokenAt(float slot, vec2 local, vec2 at, float swing) {
	vec2 off = 2.6 * vec2(lumpy(at * 0.31), lumpy(at * 0.31 + 17.0)) + 1.1 * vec2(lumpy(at * 1.3 + 5.0), lumpy(at * 1.3 + 31.0));
	off *= smoothstep(0.4, 0.8, swing);
	return textureLod(tFlow, atlasAt(slot, clamp(local + off, vec2(-0.9), vec2(32.9))), 0.0).z;
}

/** 1 on a lake, 0 on whatever runs. */
float stillness(float swing) { return clamp((0.12 - swing) / 0.1, 0.0, 1.0); }

/** Slope and height of the waves big enough to rock a boat. */
vec3 heave(vec2 at, float still, float rough) {
	vec3 sum = vec3(0.0);
	if (still > 0.0)
		for (int i = 0; i < ${SWELLS.lake}; i++) {
			vec4 s = uLake[i];
			float turn = dot(s.xy, at) + s.z;
			sum += still * s.w * vec3(s.xy * cos(turn), sin(turn));
		}
	if (still < 1.0)
		for (int i = 0; i < ${SWELLS.river}; i++) {
			vec4 s = uRiver[i];
			float turn = dot(s.xy, at) + s.z;
			sum += (1.0 - still) * rough * s.w * vec3(s.xy * cos(turn), sin(turn));
		}
	return sum;
}
`;

/** For steps that start from a place in the city and not from a tile. */
export const FIND_GLSL = /* glsl */ `
uniform highp sampler2D tIndex;
/** The tile at a place and its base level, or less than 0. */
vec2 tileAt(vec2 at) {
	vec2 cell = floor((at - uFrame.xy) / ${f(TILE)});
	if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uFrame.z || cell.y >= uFrame.w) return vec2(-1.0, 0.0);
	return texelFetch(tIndex, ivec2(cell), 0).xy;
}
vec2 inTile(vec2 at) { return mod(at - uFrame.xy, ${f(TILE)}); }
/** Metres from the outline of all water and its gravel; -12 where there is none about. For shaders
 * that already hold the water's own uniforms; all others take holes.ts. */
float waterEdge(vec2 at) {
	float slot = tileAt(at).x;
	return slot < -0.5 ? -12.0 : bedAt(slot, inTile(at)).z;
}
`;
