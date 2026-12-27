// The one material of the body. It takes part in the city's weather like every other, and adds what
// is seen from half an arm's length: skin with depth, cloth with threads, shadows between fingers.
import {
	type Matrix3,
	MeshStandardMaterial,
	ShaderChunk,
	type Texture,
	type Vector2,
	type Vector3,
	type Vector4
} from 'three';
import { weathered } from '../../../surface';
import { BUMPS, COLOUR, DRESS, ROUGH } from './dress.glsl';
import { ANSWER, LIGHT, SHADE, SUN } from './light.glsl';

export type Inks = {
	tRelief: { value: Texture | null };
	tTone: { value: Texture | null };
	/** Brown, blood, nothing yet, how blue the veins are. */
	uSkin: { value: Vector4 };
	tCloth: { value: Texture | null };
	uTint: { value: Vector3[] };
	uWear: { value: Vector4[] };
	uPolish: { value: Vector4 };
	/** How much broader somebody is than the shape, and whether they wear gloves. */
	uMore: { value: Vector2 };
	uBar: { value: Vector4[] };
	uGroup: { value: Vector4[] };
	uToBody: { value: Matrix3 };
	/** What is overhead: `roof` of doing.ts. */
	uRoof: { value: number };
};

const VERTEX = /* glsl */ `
attribute vec2 made;
uniform vec2 uMore;
varying vec3 vBodyAt;
varying vec2 vMap;
varying vec3 vRestAt;
flat varying float vStuff;
varying float vDeep;
`;
/** Flesh and cloth stand out along the skin: trunk and coat most, hands hardly. */
const BROADER = /* glsl */ `
#include <begin_vertex>
{
	float glove = made.x < 0.5 ? 0.0011 : made.x < 1.5 ? -0.0016 : 0.0;
	float more = made.x < 1.5 ? 0.007 : made.x < 2.5 ? 0.075 : made.x < 3.5 ? 0.05 : 0.0;
	transformed += normal * (uMore.x * more + uMore.y * glove);
}
`;
const CORNER = /* glsl */ `
vBodyAt = transformed;
vMap = uv;
vRestAt = position;
vStuff = made.x;
vDeep = made.y;
if (uMore.y > 0.5 && made.x < 1.5) {
	// A glove is cloth over the same hand; its threads are measured on the skin's picture.
	vStuff = 9.0;
	vMap = uv * vec2(0.46, 0.23);
	vDeep = 0.25;
}
`;

/**
 * Where three's shader asks the sun's shadow map. The bars know how the body shades itself, finely;
 * the map knows it in lumps of two centimetres. So the map is asked a hand's thickness nearer to
 * the sun, outside of the body: for what falls on it, and for what shines through a hand.
 */
const MEETS =
	/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? sunReaches\( (.+?), (.+?) \) : 1\.0;/;
const OUTSIDE = `if ( directLight.visible && receiveShadow ) directLight.color *= sunOnBody( $1,
	$2 + inverseTransformDirection( directLight.direction, viewMatrix ) * 0.08 );
if ( bodySkin > 0.5 ) bodyFull = directLight.color;`;

export function bodyMaterial(inks: Inks): MeshStandardMaterial {
	const material = weathered(new MeshStandardMaterial({ roughness: 0.6 }), {
		soak: 0.12,
		film: 0.3,
		snow: false,
		head: LIGHT + DRESS,
		colour: COLOUR,
		rough: ROUGH
	});
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, inks);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${VERTEX}`)
			.replace('#include <begin_vertex>', BROADER)
			.replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${CORNER}`);
		const lamps = ShaderChunk.lights_fragment_begin.replace(MEETS, OUTSIDE);
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <lights_physical_pars_fragment>',
				`#include <lights_physical_pars_fragment>\n${ANSWER}`
			)
			.replace('#include <shadowmap_pars_fragment>', SUN)
			.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMPS}`)
			.replace('#include <lights_fragment_begin>', lamps)
			.replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${SHADE}`);
	};
	material.customProgramCacheKey = () => 'guest body';
	return material;
}
