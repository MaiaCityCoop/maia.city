// The one material of the field: what a corner is made of comes with the shape.
import { DoubleSide, MeshStandardMaterial, type Texture, Vector3 } from 'three';
import { also } from '../../lake/seehaus/skins';
import { weathered } from '../../surface';
import { fairLight, inFairLight } from './light';
import { COLOUR, GLOW, HEAD, ROUGH } from './skin.glsl';

/** 1 while the fair is on, by day too; the pictures of the signs. */
export const party = {
	/** How full the lanes are, 0 to 1. */
	uFull: { value: 0 },
	uParty: { value: 0 },
	/** Doors behind which a hall is really there: the city's x and z, and 1 for yes. */
	uInner: { value: [new Vector3(), new Vector3()] },
	uSigns: { value: null as Texture | null }
};

export function fairSkin(): MeshStandardMaterial {
	const m = weathered(new MeshStandardMaterial({ roughness: 0.62, side: DoubleSide }), {
		...{ soak: 0.22, film: 0.2, head: HEAD, colour: COLOUR, rough: ROUGH, glow: GLOW }
	});
	const own = also(m, 'fair', (shader) => {
		Object.assign(shader.uniforms, party, fairLight);
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nattribute vec4 paint;\nvarying vec2 vClay;\nvarying vec4 vPaint;'
			)
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvClay = uv;\nvPaint = paint;')
			// The weather asks where in the city a point is; here every thing has a place of its own.
			.replace(
				'vec3 cityUp = objectNormal;',
				`vec3 cityUp = objectNormal;
				#ifdef USE_BATCHING
					cityAt = batchingMatrix * cityAt;
					cityUp = mat3(batchingMatrix) * cityUp;
				#endif`
			);
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <metalnessmap_fragment>',
			'#include <metalnessmap_fragment>\nmetalnessFactor = clayMetal * (1.0 - 0.8 * cityLying);'
		);
	});
	return inFairLight(own);
}
