// One material for all water and its banks. It stands on three's own standard material, so sun,
// shadows, sky and weather fall on it as on everything else; what a pixel is made of comes from
// glsl/body.ts and glsl/skin.ts.
import { type IUniform, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three';
import { flows } from '../render/gather/movers';
import { weathered } from '../surface';
import { ATLAS_GLSL } from './glsl/atlas';
import { BODY_GLSL } from './glsl/body';
import { SKIN_GLSL } from './glsl/skin';
import type { Air } from '../part';
import { YEAR } from '../meadow/seasons';
import { underSky } from '../meadow/light';
import { blocks } from './blocks';
import { pebbles, ripples } from './pictures';
import type { Sheet } from './sheet';
import { type Swell, SWELLS, type Tide } from './tide';
import { RINGS, type Wakes } from './wakes';
import { WAVE_GLSL } from './wave';

const some = (n: number) => Array.from({ length: n }, () => new Vector4());

export type WaterUniforms = ReturnType<typeof uniformsOf>;

type Pictures = ReturnType<Sheet['textures']>;

export function uniformsOf(sheet: Sheet, drawn?: (x: number, z: number) => boolean) {
	return uniformsFrom(sheet.textures(drawn), sheet.meta);
}

export function uniformsFrom({ flow, bed, index }: Pictures, meta: Sheet['meta']) {
	const { minX, minZ, wide, high } = meta;
	const stones = pebbles();
	const size = flow.image as { width: number; height: number };
	const one = <T>(value: T): IUniform<T> => ({ value });
	return {
		tFlow: one(flow),
		tBed: one(bed),
		tIndex: one(index),
		tRipple: one(ripples()),
		tPebble: one(stones.colour),
		tPebbleShape: one(stones.shape),
		tBlocks: one(blocks()),
		uTurf: one(new Vector3()),
		uStraw: one(new Vector3()),
		uFallen: one(0),
		uFrame: one(new Vector4(minX, minZ, wide, high)),
		uAtlas: one(new Vector2(size.width, size.height)),
		uRise: one(0),
		uBrown: one(0),
		uIce: one(0),
		uLeaves: one(0),
		uRain: one(0),
		uBreeze: one(new Vector2()),
		uLake: one(some(SWELLS.lake)),
		uRiver: one(some(SWELLS.river)),
		uRings: one(some(RINGS)),
		uRingCount: one(0)
	};
}

const copy = (to: Vector4[], from: readonly Swell[]) => {
	for (let i = 0; i < from.length; i++) {
		const s = from[i]!;
		to[i]!.set(s[0], s[1], s[2], s[3]);
	}
};

export function feed(u: WaterUniforms, tide: Tide, wakes: Wakes, air: Air): void {
	u.uRise.value = tide.rise;
	u.uBrown.value = tide.brown;
	u.uIce.value = tide.ice;
	u.uLeaves.value = tide.leaves;
	u.uRain.value = air.rain;
	const { leaf, through, straw, fallen } = YEAR[air.season];
	// A bank's grass is the lawn's, only longer: what a deep sward sends back, and some of it twice.
	const [r, g, b] = [0, 1, 2].map((i) => 1.35 * underSky(leaf[i]!, through[i]!));
	u.uTurf.value.set(r!, g!, b!);
	u.uStraw.value.set(...straw);
	u.uFallen.value = fallen;
	u.uBreeze.value.set(tide.windX, tide.windZ);
	copy(u.uLake.value, tide.lake);
	copy(u.uRiver.value, tide.river);
	u.uRingCount.value = wakes.alive;
	for (let i = 0; i < wakes.alive; i++) u.uRings.value[i]!.fromArray(wakes.rings, i * 4);
}

const VERTEX = /* glsl */ `
attribute vec4 aTile;
/** Metres between the points of this mesh. */
attribute float aStep;
flat varying vec2 vTile;
centroid varying vec2 vLocal;
uniform float uTime;
`;
/** The higher of the two shows: the moving water, or the bank and the gravel. */
const PLACE = /* glsl */ `
vec2 local = position.xz;
vec2 at = aTile.xy + local;
vec4 bed = bedAt(aTile.z, local);
if (aStep > 1.5 && bed.z < 0.0) {
	// A coarse mesh would stretch the bank's line up into the air: it ends at the outline.
	vec2 inward = vec2(bedAt(aTile.z, local + vec2(1.0, 0.0)).z - bedAt(aTile.z, local - vec2(1.0, 0.0)).z,
		bedAt(aTile.z, local + vec2(0.0, 1.0)).z - bedAt(aTile.z, local - vec2(0.0, 1.0)).z);
	vec2 edge = clamp(local - inward / max(length(inward), 0.1) * bed.z, vec2(-0.5), vec2(32.5));
	bed.xy = bedAt(aTile.z, edge).xy;
}
if (aStep < 1.5) bed.y += gnawed(at, bed.y, bed.z, bed.w);
float still = stillness(bed.w);
float deep = bed.w * uRise - bed.y;
float free = clamp(deep / 0.5, 0.0, 1.0);
float high = heave(at, still, flowAt(aTile.z, local).z).z * free + eisbachWave(at).x;
vec3 transformed = vec3(at.x, aTile.w + bed.x + max(bed.w * uRise + high, bed.y) - position.y, at.y);
vTile = aTile.zw;
vLocal = local;
`;

/**
 * Smoothed edges are painted for the middle of a pixel even if that lies beside the triangle. Where
 * the surface is level with the eye, "beside" is kilometres off, and such a pixel flares up like a
 * lamp. With this word the card asks for a place inside the triangle.
 */
export const inside = (shader: string): string =>
	shader.replace(/\bvarying vec3 (vCity|vUpward|vViewPosition);/g, 'centroid varying vec3 $1;');

export function waterMaterial(uniforms: WaterUniforms): MeshStandardMaterial {
	const material = weathered(new MeshStandardMaterial({ roughness: 1 }), {
		soak: 0.3,
		film: 0.24,
		head: `${ATLAS_GLSL}\n${SKIN_GLSL}\n${BODY_GLSL}`,
		// Snow and rain lie on the banks and the ice, not on open water.
		colour: `diffuseColor.rgb = waterColour();
			#define uSnow snowHere
			#define uWet wetHere`,
		rough: 'roughnessFactor = waterRough;'
	});
	const weather = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${VERTEX}\n${ATLAS_GLSL}\n${WAVE_GLSL}`)
			.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
			.replace('#include <begin_vertex>', PLACE);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <normal_fragment_maps>',
				'normal = normalize((viewMatrix * vec4(waterUp, 0.0)).xyz);'
			)
			.replace(
				'#include <lights_physical_fragment>',
				`#include <lights_physical_fragment>
				// Water throws back half as much as stone does when one looks straight down.
				material.specularColor = mix(material.specularColor, vec3(0.0204), waterFlat);
				material.specularColorBlended = mix(material.specularColorBlended, vec3(0.0204), waterFlat);
				material.specularF90 = mix(1.0, 1.0 - 1.5 * material.roughness, waterFlat);`
			)
			// The sun in one small wave is thousands of times brighter than the sky, and the glow of
			// a weir full of them would swallow the river. Cut off here it still glitters.
			.replace(
				'#include <opaque_fragment>',
				'outgoingLight = sound(outgoingLight, 9.0);\n#include <opaque_fragment>'
			);
		shader.vertexShader = inside(shader.vertexShader);
		shader.fragmentShader = inside(shader.fragmentShader);
	};
	material.customProgramCacheKey = () => 'water';
	flows(material, 'isWater > 0.5');
	return material;
}
