// The one material of boats, oars, jetty and hut. Every boat has two rows of numbers in a small
// texture: its colours, its number and its own wear; so the whole hire is one draw call.
import {
	DataTexture,
	FloatType,
	MeshPhysicalMaterial,
	NearestFilter,
	RGBAFormat,
	type WebGLRenderer
} from 'three';
import { loadPhotos, PHOTO_GLSL, photos } from '../../../materials';
import { weathered } from '../../../surface';
import { BODIES, COLOUR, FRAGMENT_HEAD, VERTEX, VERTEX_HEAD } from './paint';
import { writePaper } from './paper';

/** Colour and number; second colour (oars: how wet the blade is) and the boat's own wear. */
export class Cards {
	readonly data: Float32Array;
	readonly texture: DataTexture;

	constructor(count: number) {
		const high = Math.max(Math.ceil((count * 2) / 128), 1);
		this.data = new Float32Array(128 * high * 4);
		this.texture = new DataTexture(this.data, 128, high, RGBAFormat, FloatType);
		this.texture.minFilter = this.texture.magFilter = NearestFilter;
		this.texture.needsUpdate = true;
	}

	put(id: number, colour: readonly number[], no: number, second: readonly number[], own: number) {
		this.data.set([...colour, no, ...second, own], id * 8);
		this.texture.needsUpdate = true;
	}
}

export function boatPaint(cards: Cards): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, clearcoat: 1 });
	weathered(material, {
		soak: 0.18,
		film: 0.12,
		head: `${PHOTO_GLSL}\n${FRAGMENT_HEAD}\n${BODIES}`,
		colour: COLOUR,
		rough: 'roughnessFactor = skin.rough;'
	});
	const paper = { value: writePaper() };
	// Drawn for this paint alone, five megabytes with its smaller copies: it goes when the paint goes.
	material.addEventListener('dispose', () => paper.value?.dispose());
	const base = material.onBeforeCompile.bind(material);
	material.onBeforeCompile = (shader, renderer: WebGLRenderer) => {
		base(shader, renderer);
		Object.assign(shader.uniforms, photos, { uCards: { value: cards.texture }, uPaper: paper });
		void loadPhotos(renderer);
		shader.vertexShader = shader.vertexShader
			.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${VERTEX_HEAD}`)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`)
			.replace(
				'vCity = (modelMatrix * cityAt).xyz;',
				`cityAt = batchingMatrix * cityAt;
				cityUp = mat3(batchingMatrix) * cityUp;
				vCity = (modelMatrix * cityAt).xyz;
				vEye = -mvPosition.xyz;`
			);
		const after = (chunk: string, code: string) => {
			shader.fragmentShader = shader.fragmentShader.replace(
				`#include <${chunk}>`,
				`#include <${chunk}>\n${code}`
			);
		};
		after('metalnessmap_fragment', 'metalnessFactor = skin.metal * (1.0 - cityLying);');
		after('normal_fragment_maps', 'normal = cityLean(normal, skin.lean, vGrain, -vViewPosition);');
		after(
			'lights_physical_fragment',
			`material.clearcoat = skin.coat * (1.0 - cityLying);
			material.clearcoatRoughness = clamp(skin.coatRough, 0.05, 1.0);
			// Light goes from the varnish into the wood without a second mirror between them.
			material.specularColor *= 1.0 - 0.7 * material.clearcoat;`
		);
		// Deep in the boat little sky comes in, and what comes in is brown from the wood.
		after(
			'aomap_fragment',
			`reflectedLight.indirectDiffuse *= mix(vec3(1.0, 0.88, 0.76), vec3(1.0), vShade) * vShade;
			// The lake throws the sky's light up at the flanks.
			vec3 boatOut = inverseTransformDirection(normal, viewMatrix);
			float boatLow = smoothstep(0.9, 0.1, vCity.y + 20.5) * step(0.999, vShade);
			reflectedLight.indirectDiffuse *= 1.0 + 1.9 * boatLow * smoothstep(0.45, -0.25, boatOut.y);
			// All around stand trees and paths: only what looks well up mirrors the blue sky.
			vec3 boatBack = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
			vec3 boatSky = vShade * vShade * mix(vec3(0.62, 0.5, 0.34), vec3(1.0), smoothstep(0.1, 0.55, boatBack.y));
			// Inside, a flat look over a bench meets the other side of the boat and not the sky.
			boatSky *= mix(1.0, smoothstep(0.12, 0.62, boatBack.y), step(vShade, 0.995));
			reflectedLight.indirectSpecular *= boatSky;
			#ifdef USE_CLEARCOAT
				clearcoatSpecularIndirect *= boatSky;
			#endif`
		);
	};
	const key = material.customProgramCacheKey();
	material.customProgramCacheKey = () => `boats ${key}`;
	return material;
}
