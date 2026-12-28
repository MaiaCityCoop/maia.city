// Puts our own places and normals into three's materials, for the picture and for the shadow maps,
// so models read from a table are lit, shadowed, rained on and fogged like everything else.
import { type IUniform, MeshDepthMaterial, type MeshStandardMaterial, ShaderChunk } from 'three';
import { shared } from '../surface';
import { foldMaps } from './look/folds';
import { strandMaps } from './look/strand-maps';

export type Graft = {
	name: string;
	uniforms: Record<string, IUniform>;
	/** Declarations, and the code that sets `placeNow` and `normalNow` (metres in the city). */
	head: string;
	body: string;
	/** Fragment code after the normal is known; it may change `normal`. */
	normal?: string;
	/** Fragment code after everything has been lit; it may change `reflectedLight`. */
	light?: string;
	/** Metres off the surface at which the sun is looked for. A round body would otherwise throw
	 * specks of its own shade on itself where the light just grazes it. */
	clear?: number;
	/** Fragment code of the shadow pass, to cut holes. */
	cut?: { head: string; body: string };
};

const PLACE = 'vec3 placeNow; vec3 normalNow;';
const ROUND = '#undef FLAT_SHADED\n';
/**
 * The search for the sun takes a surface for a plane and looks along it. Where light grazes a round
 * body that plane runs into the body itself; ours steps off it instead and needs no plane.
 */
const ROUND_SHADE = () =>
	ShaderChunk.shadowmap_pars_fragment.replace('vec2 slope = clamp(', 'vec2 slope = 0.0 * clamp(');

/** Changes a lit material. Call it after weathered(), which it wraps. */
export function graft<M extends MeshStandardMaterial>(material: M, g: Graft): M {
	const before = material.onBeforeCompile;
	const key = material.customProgramCacheKey();
	material.onBeforeCompile = (shader, renderer) => {
		before.call(material, shader, renderer);
		Object.assign(shader.uniforms, g.uniforms);
		// Everybody's cloth lies in the same folds, wherever they are.
		if (shader.fragmentShader.includes('uFolds')) shader.uniforms.uFolds = { value: foldMaps() };
		// And everybody's hair is made of the same painted locks.
		if (shader.fragmentShader.includes('uStrands'))
			shader.uniforms.uStrands = { value: strandMaps() };
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\nuniform float uTime;\n${g.head}`)
			.replace(
				'#include <beginnormal_vertex>',
				`${PLACE}\n{ ${g.body} }\nvec3 objectNormal = normalNow;`
			)
			.replace('#include <begin_vertex>', 'vec3 transformed = placeNow;');
		if (g.clear) {
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <shadowmap_pars_fragment>',
				ROUND_SHADE()
			);
			shader.vertexShader = shader.vertexShader.replace(
				'#include <shadowmap_vertex>',
				`#include <shadowmap_vertex>
				#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
					vDirectionalShadowCoord[ 0 ].xyz += normalNow * ${g.clear.toFixed(3)};
				#endif`
			);
		}
		if (g.normal)
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <normal_fragment_maps>',
				`#include <normal_fragment_maps>\n${g.normal}`
			);
		if (g.light)
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <aomap_fragment>',
				`#include <aomap_fragment>\n${g.light}`
			);
		// The geometry carries no normals, and three.js then shades every triangle flat. Ours come
		// from the table, so both halves go back to the round way.
		shader.vertexShader = ROUND + shader.vertexShader;
		shader.fragmentShader = ROUND + shader.fragmentShader;
	};
	material.customProgramCacheKey = () => `${g.name}:${key}`;
	return material;
}

/** The same places for the sun's shadow maps. */
export function shadowOf(g: Graft): MeshDepthMaterial {
	const material = new MeshDepthMaterial();
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, g.uniforms, { uTime: shared.uTime });
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\nuniform float uTime;\n${g.head}`)
			.replace('#include <begin_vertex>', `${PLACE}\n{ ${g.body} }\nvec3 transformed = placeNow;`);
		if (g.cut)
			shader.fragmentShader = shader.fragmentShader
				.replace('#include <common>', `#include <common>\n${g.cut.head}`)
				.replace('#include <map_fragment>', g.cut.body);
	};
	material.customProgramCacheKey = () => `shadow:${g.name}`;
	return material;
}
