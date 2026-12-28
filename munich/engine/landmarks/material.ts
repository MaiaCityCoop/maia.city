// One material for every landmark: which picture, which colour and how much floodlight a face gets
// is written in its corners, so all of them share one shader and one texture.
import { MeshStandardMaterial, type Texture, Vector3, Vector4, type WebGLRenderer } from 'three';
import { weathered } from '../surface';
import { pictures } from './kit/pictures';
import { colour, LAYERS, type LayerName } from './kit/skins';

/** Second colour, roughness, metal and relief of each skin. */
const FEEL: Record<LayerName, [second: number, rough: number, metal: number, relief: number]> = {
	plain: [0x33302b, 0.55, 0, 0.5],
	brick: [0xa99f90, 0.9, 0, 1],
	ashlar: [0x4a463f, 0.86, 0, 1],
	plaster: [0x8d8575, 0.9, 0, 0.6],
	tiles: [0x39332d, 0.8, 0, 1.2],
	copper: [0x37423a, 0.55, 0, 0.9],
	carved: [0x26231f, 0.86, 0, 1.2],
	lead: [0x1c2228, 0.12, 0, 0.35],
	panes: [0x161b20, 0.1, 0, 0.6],
	clock: [0xe8bd55, 0.95, 0, 0.4],
	planks: [0x20160f, 0.7, 0, 0.8],
	flowers: [0x2f5a24, 0.8, 0, 1.4],
	fresco: [0x43597a, 0.9, 0, 0],
	rustic: [0x4a463f, 0.88, 0, 1.4]
};
const at = (name: LayerName) => LAYERS.indexOf(name);
const N = LAYERS.length;

/** What changes with the hour and the season, for all landmarks at once. */
export type Lamps = Record<'uHour' | 'uFlood' | 'uBloom', { value: number }>;

const HEAD = /* glsl */ `
uniform highp sampler2DArray uSkins;
uniform vec3 uSecond[${N}];
uniform vec4 uFeel[${N}];
uniform float uHour, uFlood, uBloom;
varying vec3 vSkin;
varying vec4 vTint;
float landmarkGlass;
/** 1 on a hand of the clock that points to \`turn\` (0..1 of the dial). */
float hand(vec2 p, float turn, float reach, float wide) {
	float a = turn * 6.2831853;
	vec2 q = vec2(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a));
	float w = wide * (1.0 - 0.55 * smoothstep(0.1, reach, q.y));
	float soft = fwidth(q.x) + 0.004;
	return (1.0 - smoothstep(w, w + soft, abs(q.x))) * step(-0.18, q.y) * step(q.y, reach);
}`;

const COLOUR = /* glsl */ `
int skin = int(vSkin.z + 0.5);
vec4 texel = texture(uSkins, vec3(vSkin.xy, float(skin)));
vec3 tint = vTint.rgb * vTint.rgb;
bool glazed = skin == ${at('lead')} || skin == ${at('panes')};
landmarkGlass = glazed ? texel.g : 0.0;
float second = texel.g;
if (skin == ${at('clock')}) {
	vec2 dial = vSkin.xy * 2.0 - 1.0;
	second = max(second * step(length(dial), 1.0),
		max(hand(dial, uHour / 12.0, 0.52, 0.05), hand(dial, fract(uHour), 0.82, 0.035)));
}
vec3 first = glazed ? vec3(skin == ${at('lead')} ? 0.05 : 0.42) : tint;
// The window boxes hold geraniums from spring to autumn and fir twigs over the winter.
if (skin == ${at('flowers')}) {
	first = mix(vec3(0.012, 0.024, 0.014), first, uBloom);
	second *= mix(0.35, 1.0, uBloom);
}
diffuseColor.rgb = mix(first, uSecond[skin], second) * texel.r * 2.0;
// A roof sees only the sky; a camera set to daylight takes its blue out (facades/glsl/roofing.ts).
if (normalize(vUpward).y > 0.2) {
	if (skin == ${at('tiles')}) diffuseColor.rgb *= vec3(1.0, 1.04, 0.74);
	if (skin == ${at('copper')}) diffuseColor.rgb *= vec3(1.22, 1.02, 0.78);
}
// Rain and soot run down a wall in long streaks and gather at large in patches.
if (!glazed && skin != ${at('clock')}) {
	float along = vCity.x + vCity.z;
	float grime = cityNoise(vec2(along * 1.3, vCity.y * 0.09)) * 0.6
		+ cityNoise(vec2(along * 0.11, vCity.y * 0.16)) * 0.4;
	diffuseColor.rgb *= 1.0 - 0.24 * smoothstep(0.42, 0.95, grime) * (1.0 - abs(vUpward.y));
}`;

const ROUGH = /* glsl */ `
roughnessFactor = mix(uFeel[skin].x, uFeel[skin].x * 0.8, texel.r);
if (glazed) roughnessFactor = mix(0.6, uFeel[skin].x, landmarkGlass);
`;

const GLOW = /* glsl */ `
// Lit from the foot by lamps on the ground: faces that look down or out catch it, roofs do not.
float lampside = clamp(0.75 - 0.6 * normalize(vUpward).y, 0.0, 1.0);
// The lamps stand some ten metres apart, so the light climbs the wall in soft pools.
float pool = 0.62 + 0.38 * sin((vCity.x - vCity.z) * 0.45) * sin((vCity.x + vCity.z) * 0.45 + 1.0);
totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.76, 0.47) * vTint.a * vTint.a
	* uFlood * lampside * pool * 2.6;
if (glazed) {
	totalEmissiveRadiance += tint * landmarkGlass * uNight * 1.1 * (0.5 + texel.r);
	#if !defined(USE_ENVMAP) && NUM_HEMI_LIGHTS > 0
		// Without a mirrored sky the panes would be black by day.
		vec3 seen = normalize(vViewPosition);
		float graze = pow(1.0 - clamp(dot(seen, normal), 0.0, 1.0), 4.0);
		totalEmissiveRadiance += hemisphereLights[0].skyColor * landmarkGlass * (0.035 + 0.4 * graze);
	#endif
}
if (skin == ${at('clock')})
	totalEmissiveRadiance += mix(tint, uSecond[skin], second) * uNight * 0.9;`;

const RELIEF = /* glsl */ `
#include <normal_fragment_maps>
{
	// The picture's own axes on this face, from how its corners run across the screen.
	vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
	vec2 s0 = dFdx(vSkin.xy), s1 = dFdy(vSkin.xy);
	vec3 a = cross(q1, normal), b = cross(normal, q0);
	vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
	float size = max(dot(T, T), dot(B, B));
	vec2 slope = (texel.ba * 2.0 - 1.0) * uFeel[skin].z;
	if (size > 0.0) normal = normalize(normal - (T * slope.x + B * slope.y) * inversesqrt(size));
}`;

const GILT = /* glsl */ `
#include <metalnessmap_fragment>
#ifdef USE_ENVMAP
// Gold leaf is the only plain skin as yellow as this, and the only one that mirrors the sky.
if (skin == ${at('plain')} && tint.g > tint.b * 4.0) {
	metalnessFactor = 0.85;
	roughnessFactor = 0.34;
}
#endif`;

/** The stones' pictures lie on a card once, however many parts of the city are built of them. */
const sheets = new WeakMap<WebGLRenderer, { texture: Texture; users: number }>();
/** Whether they do by now; else whoever has a helper lets him paint them (stream/stone). */
export const hasSheet = (renderer: WebGLRenderer): boolean => sheets.has(renderer);
function openSheet(renderer: WebGLRenderer, painted?: Uint8Array<ArrayBuffer>) {
	const own = sheets.get(renderer) ?? {
		texture: pictures(Math.min(renderer.capabilities.getMaxAnisotropy(), 8), painted),
		users: 0
	};
	sheets.set(renderer, own);
	own.users++;
	const dispose = () => {
		if (--own.users > 0) return;
		own.texture.dispose();
		sheets.delete(renderer);
	};
	return { texture: own.texture, dispose };
}

/** `texture` is only there to be given back, once, when the part goes. */
export function masonry(
	renderer: WebGLRenderer,
	painted?: Uint8Array<ArrayBuffer>
): {
	material: MeshStandardMaterial;
	lamps: Lamps;
	texture: { dispose(): void };
} {
	const sheet = openSheet(renderer, painted);
	const lamps: Lamps = { uHour: { value: 12 }, uFlood: { value: 0 }, uBloom: { value: 1 } };
	const material = weathered(new MeshStandardMaterial({ roughness: 0.9 }), {
		soak: 0.3,
		head: HEAD,
		colour: COLOUR,
		rough: ROUGH,
		glow: GLOW
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, gl) => {
		weather.call(material, shader, gl);
		Object.assign(shader.uniforms, lamps, {
			uSkins: { value: sheet.texture },
			uSecond: { value: LAYERS.map((n) => new Vector3(...colour(FEEL[n][0]))) },
			uFeel: { value: LAYERS.map((n) => new Vector4(FEEL[n][1], FEEL[n][2], FEEL[n][3], 0)) }
		});
		// Corners told in whole steps say how many of them go into a repeat of the picture
		// (engine/stream/stone/data.ts); a list of three numbers is read with a one behind them.
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec4 aSkin;\nattribute vec4 aTint;\nvarying vec3 vSkin;\nvarying vec4 vTint;'
			)
			.replace(
				'#include <begin_vertex>',
				'#include <begin_vertex>\nvSkin = vec3(aSkin.xy / aSkin.w, aSkin.z);\nvTint = aTint;'
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_fragment_maps>', RELIEF)
			.replace('#include <metalnessmap_fragment>', GILT);
	};
	return { material, lamps, texture: sheet };
}
