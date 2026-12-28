// One material for the whole stream: the plan's shape moves its points, the grain and the gorge
// give it colour, and weathered() brings the clouds' shadow and the city's light.
import { type DataTexture, MeshStandardMaterial, ShaderChunk, Vector3 } from 'three';
import type { Frame } from '../../part';
import { flows } from '../../render/gather/movers';
import { sky } from '../../sky/uniforms';
import { shared, weathered } from '../../surface';
import { crestAt, SURFACE_GLSL, ZERO } from '../plan';
import { FLOW_GLSL } from './flow.glsl';
import { GORGE_GLSL } from './gorge.glsl';
import { SKIN_COLOUR, SKIN_HEAD, SKIN_LIGHT, SKIN_NORMAL, SKIN_ROUGH } from './skin.glsl';
import { yearOf } from './year';

export type WaterUniforms = Record<string, { value: unknown }>;

const VERTEX_HEAD = /* glsl */ `
uniform float uTime;
varying vec4 vWave;
varying vec3 vLean;
${SURFACE_GLSL}
${FLOW_GLSL}
`;
const VERTEX_NORMAL = /* glsl */ `
	vec4 here_ = eisbachSurface(position.xz);
	vec2 step_ = vec2(0.1, 0.0);
	vLean.xy = (vec2(eisbachSurface(position.xz + step_.xy).x, eisbachSurface(position.xz + step_.yx).x) - here_.x) / 0.1;
	vec2 stream_ = toStream(position.xz);
	float behind_ = behindCrest(stream_);
	here_.y = foamHere(stream_, behind_, here_.y);
	float lift_ = liftAt(stream_, behind_, here_.y, here_.w);
	vLean.z = here_.x;
	vWave = vec4(here_.yzw, here_.x + lift_ - eisbachBed(position.xz));
	vec3 objectNormal = normalize(vec3(-vLean.x, 1.0, -vLean.y));
`;

export function waterUniforms(matter: DataTexture, lean: DataTexture): WaterUniforms {
	return {
		tMatter: { value: matter },
		tLean: { value: lean },
		uTime: shared.uTime,
		uLand: sky.uLand,
		uCrest: { value: new Vector3() },
		uBody: { value: new Vector3() },
		uMilk: { value: new Vector3() },
		uBed: { value: new Vector3() },
		uWood: { value: new Vector3() },
		uCrowns: { value: new Vector3() },
		uWell: { value: new Vector3() },
		uGlare: { value: 1 },
		uRays: { value: 1 },
		uStand: { value: new Vector3() }
	};
}

/** The crest of the plan at a second as a bow: metres down the stream over metres across it. */
export function crestBow(time: number, out = new Vector3()): Vector3 {
	const west = crestAt(-5, time);
	const mid = crestAt(0, time);
	const east = crestAt(5, time);
	return out.set(mid, (east - west) / 10, (east + west - 2 * mid) / 50);
}

/** Tells the card where the crest runs now, and what the season does to the water. */
export function tellWater(u: WaterUniforms, { time, air, sun }: Frame): void {
	crestBow(time, u.uCrest!.value as Vector3);
	const year = yearOf(air);
	(u.uBody!.value as Vector3).fromArray(year.body);
	(u.uMilk!.value as Vector3).fromArray(year.milk);
	(u.uBed!.value as Vector3).fromArray(year.bed);
	(u.uWood!.value as Vector3).fromArray(year.wood);
	(u.uCrowns!.value as Vector3).fromArray(year.crowns);
	// A high sun lights the crowns, and they send some of it down: white water stays white in shade.
	const high = Math.min(Math.max(sun.altitude / 25, 0), 1) * (1 - air.cover);
	const reaches = year.reaches * (1 + 0.5 * high);
	(u.uWell!.value as Vector3).set(reaches, year.murk, Math.min(air.rain, 1));
	(u.uStand!.value as Vector3).fromArray(year.stand);
	// A blue sky is darker than a white one, against what the sun lights down here.
	u.uGlare!.value = year.glare * (0.3 + 0.7 * air.cover);
}

/** The soft edge of a shadow is found by a few look-ups, turned by chance in every pixel. On white
 * water one would see the dots. Here four neighbours share the turn a quarter each, so that together
 * they look evenly all around; SKIN_LIGHT then gives all four their mean. */
const quartered = (chunk: string): string =>
	chunk.replaceAll(
		'interleavedGradientNoise( gl_FragCoord.xy )',
		`fract( interleavedGradientNoise( floor( gl_FragCoord.xy * 0.5 ) )
			+ dot( mod( floor( gl_FragCoord.xy ), 2.0 ), vec2( 0.25, 0.5 ) ) )`
	);

export function waterMaterial(uniforms: WaterUniforms): MeshStandardMaterial {
	const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
	weathered(material, {
		...{ soak: 0, film: 0.2, snow: false },
		...{ head: `${SURFACE_GLSL}\n${FLOW_GLSL}\n${SKIN_HEAD}`, colour: SKIN_COLOUR },
		rough: SKIN_ROUGH
	});
	const inner = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		inner.call(material, shader, renderer);
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`)
			.replace('#include <beginnormal_vertex>', VERTEX_NORMAL)
			.replace(
				'#include <begin_vertex>',
				`vec3 transformed = vec3(position.x, ${ZERO.toFixed(3)} + here_.x + lift_, position.z);`
			);
		const after = (chunk: string, code: string) => {
			shader.fragmentShader = shader.fragmentShader.replace(
				`#include <${chunk}>`,
				`#include <${chunk}>\n${code}`
			);
		};
		shader.fragmentShader = shader.fragmentShader.replace(
			'#include <shadowmap_pars_fragment>',
			quartered(ShaderChunk.shadowmap_pars_fragment)
		);
		after('envmap_physical_pars_fragment', GORGE_GLSL);
		after('normal_fragment_maps', SKIN_NORMAL);
		after('aomap_fragment', SKIN_LIGHT);
	};
	material.customProgramCacheKey = () => 'eisbach-water';
	flows(material);
	return material;
}
