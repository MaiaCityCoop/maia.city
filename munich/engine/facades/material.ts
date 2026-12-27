// The one material of all houses with faces: three's own lighting and the city's weather around
// the drawing in glsl/.
import { MeshStandardMaterial, type Texture } from 'three';
import { weathered } from '../surface';
import { COMMON } from './glsl/common';
import { FRONT } from './glsl/front';
import {
	BOUNCE,
	COLOUR,
	GLOW,
	LIGHT,
	NORMAL,
	ROUGH,
	SHARE,
	VERTEX,
	VERTEX_HEAD
} from './glsl/light';
import { PASSAGE } from './glsl/passage';
import { RHYTHM } from './glsl/rhythm';
import { ROOF } from './glsl/roof';
import { SHOP } from './glsl/shop';
import { STREET } from './glsl/street';
import { WALL } from './glsl/wall';
import { WINDOW } from './glsl/window';

export type FaceUniforms = {
	uGrain: { value: Texture };
	uSigns: { value: Texture };
	uHour: { value: number };
	/** How much of the window boxes is in flower (air.ts). */
	uBloom: { value: number };
};

/** Where surface.ts works out how wet a place is: under a roof it stays dry and free of snow. */
export const WETTED = 'float citySoaked = uWet * (1.0 - cityLying);';

export function facesMaterial(uniforms: FaceUniforms): MeshStandardMaterial {
	const material = weathered(new MeshStandardMaterial({ vertexColors: true }), {
		soak: 0.3,
		film: 0.22,
		head: [COMMON, STREET, RHYTHM, WINDOW, WALL, SHOP, FRONT, ROOF, PASSAGE, BOUNCE].join('\n'),
		colour: COLOUR,
		rough: ROUGH,
		glow: GLOW
	});
	const weather = material.onBeforeCompile;
	const key = material.customProgramCacheKey();
	material.onBeforeCompile = (shader, renderer) => {
		weather.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
		shader.fragmentShader = shader.fragmentShader
			.replace(WETTED, `cityLying *= 1.0 - fCover;\n${WETTED.replace(';', ' * (1.0 - fCover);')}`)
			.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`)
			.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT}`)
			.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${SHARE}`);
	};
	material.customProgramCacheKey = () => `faces ${key}`;
	return material;
}
