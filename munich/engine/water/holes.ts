// How the ground makes room for the water. Whoever paints land includes HOLES_GLSL in the head of
// its material, adds `holes` to its uniforms and writes at the start of its colour
//
//   if (inWater(vCity.xz)) discard;
//
// Until the water has been built inWater() is false everywhere, so the ground can carry this
// before the water is plugged in, and looks as ever when it is taken out.
import { type Texture, Vector2, Vector4 } from 'three';
import { WAVE_SEAM_GLSL, waveSeam } from '../eisbach/seam';
import { TILE } from './file';
import { ACROSS, PAD } from './sheet';

export const holes = {
	tHoleIndex: { value: null as Texture | null },
	tHoleBed: { value: null as Texture | null },
	uHoleFrame: { value: new Vector4() },
	uHoleAtlas: { value: new Vector2(1, 1) },
	/** 1 while there is water to make room for. */
	uHoles: { value: 0 },
	...waveSeam
};

const f = (v: number) => v.toFixed(1);

export const HOLES_GLSL = /* glsl */ `
${WAVE_SEAM_GLSL}
uniform highp sampler2D tHoleIndex;
uniform sampler2D tHoleBed;
uniform vec4 uHoleFrame;
uniform vec2 uHoleAtlas;
uniform float uHoles;
/** Whether the water's own mesh covers a place, with its gravel and its banks. */
bool inWater(vec2 at) {
	if (atWave(at, 0.3)) return true;
	if (uHoles < 0.5) return false;
	vec2 from = at - uHoleFrame.xy, cell = floor(from / ${f(TILE)});
	if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uHoleFrame.z || cell.y >= uHoleFrame.w) return false;
	float slot = texelFetch(tHoleIndex, ivec2(cell), 0).x;
	if (slot < -0.5) return false;
	vec2 tile = vec2(mod(slot, ${f(ACROSS)}), floor(slot / ${f(ACROSS)})) * ${f(PAD)} + 1.0;
	return textureLod(tHoleBed, (tile + from - cell * ${f(TILE)}) / uHoleAtlas, 0.0).z > 0.0;
}
`;
