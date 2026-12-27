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
